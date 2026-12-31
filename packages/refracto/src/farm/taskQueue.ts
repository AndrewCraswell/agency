import { partition, sumBy } from "es-toolkit"
import type { FarmTask } from "../contracts/captureFarm.ts"
import type { BrowserName } from "../contracts/captureRunner.ts"
import { median } from "./median.ts"

/**
 * How many machines may work on the same task at once. The second one can be just as slow, for example because its page still
 * has to start.
 */
const MOST_COPIES = 4

/** How many machines with one page a task may stop before it counts as the reason. */
const MOST_LOSSES = 3

/**
 * How many machines with several pages have to stop while they do a task before a machine does it alone. Without that, one
 * task that stops every machine would go from one to the next, and stop more of them the larger the farm is.
 */
const SUSPICIONS_TO_TEST = 2

/** How many machines have to stop with a task before it counts as the reason, however many pages they had. */
const MOST_STOPS = SUSPICIONS_TO_TEST + MOST_LOSSES

/** How much longer than expected the last machine has to take before another one tries the task too. */
const SLOW_FACTOR = 2
const SLOWEST_START_MS = 1000

/** Tasks that take this much longer than most go first. One that starts last would hold up the whole run. */
const LONG_FACTOR = 1.5

/** How many tasks one worker gets at once in a large run, so that a farm of a thousand machines doesn't ask too often. */
const MOST_AT_ONCE = 8

/** How often a free machine looks for a task that another one is slow with. */
export const LOOK_AGAIN_MS = 250

/** How long a task probably takes when nobody has done one yet. All of a new project's tasks are new ones. */
const GUESS_MS = 1500

/**
 * How much longer a machine needs for a new task. It captures the story twice, and waits longer the second time. More of its
 * pages then work at once, so it is less than twice as long.
 */
const NEW_FACTOR = 1.7

/** How many tasks it takes to tell whether all of them have become faster or slower. In fewer, one slow task decides. */
const ENOUGH_FOR_PACE = 50

/** What someone wants to have done. */
export interface NamedTask extends FarmTask {
  /** Whether it is more work than usual, because nobody has approved what the story looks like. */
  isNew?: boolean
}

/** A task as a machine gets it. */
export interface Task {
  id: number
  text: string
  /** What the machine that did it in an earlier run wanted to know the next time. */
  note?: string
}

/** What the farm knows about a task from earlier runs. */
export interface TaskMemory {
  ms: number
  note?: string
}

/** What a machine tells about a task that it did. */
export interface TaskReport extends TaskMemory {
  /** How long the task probably takes next time, if some of the work was only needed this once. */
  nextMs?: number
  /** Whether it was the first task of its page. That one also starts the code of the whole Storybook. */
  isFirst?: boolean
  /** How long the code took to start, of the task and of the whole Storybook. */
  startMs?: number
}

export type TaskMemories = Readonly<Record<string, TaskMemory>>

/** What a finished task taught the farm. */
interface LearnedTask extends TaskMemory {
  rememberedMs: number | null
  isFirst: boolean
  /** How long the code took to start, if its machine said so. */
  startMs?: number
}

interface TaskState extends Task {
  browser?: BrowserName
  name: string
  /** How long it took in earlier runs. */
  rememberedMs: number | null
  /** How long it probably takes in this run. */
  expectedMs: number | null
  /** Who works on it, and since when. */
  takers: Map<string, number>
  /** Since when a page of each machine works on it. A machine takes more tasks than it has pages. */
  begunAt: Map<string, number>
  /** How many machines with one page have stopped while they did it. */
  losses: number
  /** How many with several pages have stopped. The others can have been the reason, or they were too many together. */
  suspicions: number
  isDone: boolean
}

function matches({ browser }: TaskState, browsers?: readonly BrowserName[]): boolean {
  return !browsers || !browser || browsers.includes(browser)
}

/** Whether a task could be why machines stop. Doing it alone shows that. */
const isSuspect = ({ suspicions }: TaskState) => suspicions >= SUSPICIONS_TO_TEST

/** What a machine has to do, and how many tasks it does at once. */
interface Load {
  tasks: TaskState[]
  pages: number
}

/**
 * Decides which machine does which task. Every machine takes the next one when it is free, so a slow machine simply does
 * fewer. When none are left, a free machine also tries what another one has had for long, and the first answer counts.
 */
export function createTaskQueue(
  named: readonly NamedTask[],
  memories: TaskMemories = {},
  now: () => number = Date.now
) {
  function createTask({ browser, isNew = false, name, text }: NamedTask, id: number): TaskState {
    const memory = memories[name]

    return {
      id,
      ...(browser && { browser }),
      name,
      text,
      ...(memory?.note && { note: memory.note }),
      rememberedMs: memory?.ms ?? null,
      expectedMs: memory ? memory.ms * (isNew ? NEW_FACTOR : 1) : null,
      takers: new Map(),
      begunAt: new Map(),
      losses: 0,
      suspicions: 0,
      isDone: false
    }
  }

  const tasks: TaskState[] = []
  /** What the finished tasks need the next time, and what they needed before. */
  const learned = new Map<string, LearnedTask>()
  let usualMs = 0
  let waiting: TaskState[] = []
  /** The tasks that wait for a machine that does nothing else. */
  let suspects: TaskState[] = []
  let left = 0
  /** How long a task probably takes. Without any earlier run, all count the same. */
  const msOf = ({ expectedMs }: TaskState) => expectedMs ?? (usualMs || 1)
  let nextLookAt = 0
  /** How long the finished tasks took, and how long they had been expected to take. Leaves out the first one of each page. */
  const finished = { count: 0, ms: 0, nextMs: 0, startMs: 0, knownMs: 0, expectedMs: 0 }

  /**
   * What each machine has, in the order in which its pages do it. It also does a task to the end that another machine has
   * finished in the meantime.
   */
  const loads = new Map<string, Load>()

  function add(more: readonly NamedTask[]): void {
    const added = more.map((task, index) => createTask(task, tasks.length + index))
    tasks.push(...added)
    left += added.length
    usualMs = median(tasks.flatMap(({ expectedMs }) => expectedMs ?? []))
    waiting = startWithLongest([...waiting, ...added], usualMs * LONG_FACTOR)
  }

  /** Notes which tasks the pages of a machine work on now. */
  function beginNext(machine: string): void {
    const load = loads.get(machine)

    load?.tasks
      .slice(0, load.pages)
      .filter(({ begunAt }) => !begunAt.has(machine))
      .forEach(({ begunAt }) => begunAt.set(machine, now()))
  }

  /** Takes tasks that together need about this long. A slow one goes alone, so that nobody gets several of them. */
  function takeShare(available: TaskState[], ms: number): TaskState[] {
    let end = 0
    let sum = 0

    while (end < Math.min(available.length, MOST_AT_ONCE) && (end === 0 || sum + msOf(available[end]!) <= ms)) {
      sum += msOf(available[end]!)
      end += 1
    }

    return available.splice(0, end)
  }

  /** Returns the task that has been worked on for longest, if that is unusually long and the machine may do it. */
  function findSlow(machine: string, isAllowed: (task: TaskState) => boolean): TaskState | undefined {
    if (now() < nextLookAt) {
      return undefined
    }

    const usual = usualMs || median([...learned.values()].map(({ ms }) => ms))
    const startOf = ({ takers }: TaskState) => Math.min(...takers.values())
    const lastStartOf = ({ takers }: TaskState) => Math.max(...takers.values())
    const limitOf = ({ expectedMs }: TaskState) => Math.max((expectedMs ?? usual) * SLOW_FACTOR, SLOWEST_START_MS)
    const open = tasks.filter(({ isDone, takers }) => !isDone && takers.size > 0 && takers.size < MOST_COPIES)

    const slow = open
      .filter((task) => now() - lastStartOf(task) > limitOf(task))
      .toSorted((a, b) => startOf(a) - startOf(b))

    // Hundreds of machines ask at once near the end of a run, and most of them would get the same answer: not yet.
    if (slow.length === 0) {
      nextLookAt = now() + LOOK_AGAIN_MS
    }

    return slow.find((task) => !task.takers.has(machine) && isAllowed(task))
  }

  /** What the finished tasks say about the next run. */
  function learn() {
    const usual = [...learned.values()].filter(({ isFirst }) => !isFirst)
    const known = usual.filter(({ rememberedMs }) => rememberedMs !== null)
    const rememberedMs = sumBy(known, (task) => task.rememberedMs!)
    const usualStartMs = finished.startMs / Math.max(1, finished.count)
    // Every task can get faster at once. The next run has to expect that right away.
    const pace = known.length < ENOUGH_FOR_PACE ? 1 : sumBy(known, ({ ms }) => ms) / Math.max(1, rememberedMs)

    /** How long a task should have taken, going by earlier runs. */
    const beforeMs = (task: LearnedTask) => (task.rememberedMs === null ? null : task.rememberedMs * pace)

    return {
      beforeMs,
      /**
       * How long a task took. The first one of a page takes long whatever it is. The longest ones always come first, so
       * without subtracting the start, the farm would never notice that one has become faster. Each task needs a little time
       * for its own code, so only what goes beyond that counts as the start.
       */
      ownMs(this: void, task: LearnedTask): number {
        if (!task.isFirst) {
          return task.ms
        }

        return task.startMs === undefined
          ? (beforeMs(task) ?? Math.min(task.ms, averageNextMs()))
          : Math.max(0, task.ms - Math.max(0, task.startMs - usualStartMs))
      }
    }
  }

  const averageMs = () => (finished.count > 0 ? finished.ms / finished.count : usualMs || GUESS_MS)
  const averageNextMs = () => (finished.count > 0 ? finished.nextMs / finished.count : averageMs())

  /** What was expected before the run, corrected by how fast this one really is. */
  const expectedNow = (expectedMs: number | null) =>
    expectedMs === null
      ? averageMs()
      : expectedMs * (finished.expectedMs > 0 ? finished.knownMs / finished.expectedMs : 1)

  /** How long it takes until a machine could begin another task. */
  function freeInMs({ pages, tasks: loaded }: Load): number {
    const pagesFreeIn = Array.from({ length: Math.max(1, pages) }, () => 0)

    loaded.forEach(({ begunAt, expectedMs }) => {
      const soonest = pagesFreeIn.indexOf(Math.min(...pagesFreeIn))
      const workedMs = Math.max(0, ...[...begunAt.values()].map((since) => now() - since))
      pagesFreeIn[soonest]! += Math.max(0, expectedNow(expectedMs) - workedMs)
    })

    return Math.min(...pagesFreeIn)
  }

  add(named)

  return {
    /** Adds more tasks to the ones that are left. */
    add,
    /** How many tasks it got so far. */
    count: () => tasks.length,
    isFinished: () => left === 0,
    /** How many tasks wait for a machine that does nothing else. */
    suspectCount: () => suspects.length,
    countLeft(this: void, browsers: readonly BrowserName[]): number {
      return sumBy(tasks, (task) => (!task.isDone && matches(task, browsers) ? 1 : 0))
    },
    hasWork(this: void, browsers: readonly BrowserName[]): boolean {
      return tasks.some((task) => !task.isDone && matches(task, browsers))
    },
    /** How long one worker would need for all that is left, going by the finished tasks. */
    workLeftMs(this: void, browsers?: readonly BrowserName[]): number {
      return sumBy(tasks, (task) => {
        const { begunAt, expectedMs, isDone } = task

        return isDone || !matches(task, browsers)
          ? 0
          : Math.max(0, expectedNow(expectedMs) - (now() - Math.min(now(), ...begunAt.values())))
      })
    },
    /** How long one worker would need for all finished tasks the next time. */
    nextWorkMs: () => sumBy([...learned.values()], learn().ownMs),
    /** What the next run can start from. */
    memories(this: void): TaskMemories {
      const { beforeMs, ownMs } = learn()
      // How tasks differ from each other changes little, but machines aren't equally fast, so one run alone says little.
      const nextMsOf = (task: LearnedTask) => ((beforeMs(task) ?? ownMs(task)) + ownMs(task)) / 2

      return Object.fromEntries(
        [...learned].map(([name, task]) => [
          name,
          { ms: Math.round(nextMsOf(task)), ...(task.note && { note: task.note }) }
        ])
      )
    },
    /**
     * Returns the next tasks for a machine. There are none when others work on all that is left. With `isAhead`, the
     * machine still has work. It only gets more while there is enough for everyone. `canTest` says whether it may do a task
     * that could be why others stopped, going by those that try it already. It gets nothing else until that one is done.
     */
    take(
      this: void,
      machine: string,
      {
        browsers,
        canTest = () => true,
        isAhead,
        pages,
        workers
      }: {
        browsers?: readonly BrowserName[]
        canTest?: (this: void, trying: ReadonlyMap<string, number>) => boolean
        isAhead: boolean
        pages: number
        workers: number
      }
    ): Task[] {
      const accepts = (task: TaskState) => matches(task, browsers)
      const available = browsers ? waiting.filter(accepts) : waiting
      const hasPlenty = available.length > workers
      const load = { tasks: loads.get(machine)?.tasks ?? [], pages }
      loads.set(machine, load)
      beginNext(machine)

      const suspect = suspects.findIndex(accepts)
      const isTest = suspect >= 0 && canTest(suspects[suspect]!.takers)
      const shareMs = sumBy(available, msOf) / (workers * 3)

      // Even a machine that started with one page can have more by now. The others wait until it's done.
      if (load.tasks.some(isSuspect) || (isTest && load.tasks.length > 0)) {
        return []
      }

      // A machine whose pages are all busy for long would only keep the next task from one that can begin it now.
      if (isAhead && (!hasPlenty || freeInMs(load) > Math.max(shareMs, averageMs()))) {
        return []
      }

      const next = isTest ? suspects.splice(suspect, 1) : takeShare(available, shareMs)

      // One more, so that a worker never waits for the next one while it is still on its way. The last ones aren't slow.
      if (hasPlenty && !isAhead && !isTest) {
        next.push(...available.splice(-1))
      }

      if (browsers && next.length) {
        waiting = waiting.filter((task) => !next.includes(task))
      }

      const mayTry = (task: TaskState) =>
        accepts(task) && (!isSuspect(task) || (load.tasks.length === 0 && canTest(task.takers)))

      const slow = next.length === 0 ? findSlow(machine, mayTry) : undefined
      const taken = slow ? [slow] : next
      taken.forEach(({ takers }) => takers.set(machine, now()))
      load.tasks.push(...taken)
      beginNext(machine)

      return taken.map(({ id, text, note }) => ({ id, text, ...(note && { note }) }))
    },
    /** Records the task time and returns whether this is its first answer. */
    finish(
      this: void,
      machine: string,
      id: number,
      { ms, nextMs = ms, note, isFirst = false, startMs }: TaskReport
    ): boolean {
      const task = tasks[id]
      const load = loads.get(machine)

      if (load) {
        load.tasks = load.tasks.filter((other) => other !== task)
        beginNext(machine)
      }

      if (!task || task.isDone) {
        return false
      }

      task.isDone = true
      left -= 1

      if (!isFirst) {
        finished.count += 1
        finished.ms += ms
        finished.nextMs += nextMs
        finished.startMs += startMs ?? 0
      }

      if (task.expectedMs !== null && !isFirst) {
        finished.knownMs += ms
        finished.expectedMs += task.expectedMs
      }

      waiting = waiting.filter((other) => other !== task)
      suspects = suspects.filter((other) => other !== task)
      learned.set(task.name, {
        ms: nextMs,
        isFirst,
        rememberedMs: task.rememberedMs,
        ...(startMs !== undefined && { startMs }),
        ...(note && { note })
      })

      return true
    },
    /**
     * Makes the tasks of a machine that stopped available again. Returns the one that stops every machine, if any. Without
     * `isBlamed`, the machine had several pages, so nobody knows which task it was, or whether they were too many.
     */
    release(this: void, machine: string, { isBlamed = true } = {}): Task | null {
      const lost = tasks.filter(({ isDone, takers }) => !isDone && takers.delete(machine))
      const begun = lost.filter(({ begunAt }) => begunAt.delete(machine))
      loads.delete(machine)

      begun.forEach((task) => {
        if (isBlamed) {
          task.losses += 1
        } else {
          task.suspicions += 1
        }
      })

      const [toTest, others] = partition(
        lost.filter(({ takers }) => takers.size === 0),
        isSuspect
      )

      suspects.push(...toTest)
      waiting = [...others, ...waiting]

      return begun.find(({ losses, suspicions }) => losses >= MOST_LOSSES || losses + suspicions >= MOST_STOPS) ?? null
    }
  }
}

/** Puts the longest tasks first, then the unknown ones. All others stay in the order in which they came. */
function startWithLongest(tasks: readonly TaskState[], longMs: number): TaskState[] {
  const [unknown, known] = partition(tasks, ({ expectedMs }) => expectedMs === null)
  const [long, other] = partition(known, ({ expectedMs }) => expectedMs! > longMs)

  return [...long.toSorted((a, b) => b.expectedMs! - a.expectedMs!), ...unknown, ...other]
}
