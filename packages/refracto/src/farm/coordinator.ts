import { sumBy } from "es-toolkit"
import { compressText, decompressText } from "../compressedText.ts"
import type { BrowserCounts } from "../contracts/captureFarm.ts"
import type { BrowserName } from "../contracts/captureRunner.ts"
import { browserSchedule } from "./browserSchedule.ts"
import { BUSY_SHARE, countMachines, countMissing, LEAST_SHARE, type Crew, type Workload } from "./machinePlan.ts"
import { median } from "./median.ts"
import { createPageStarts, type StartMemory } from "./pageStarts.ts"
import {
  createTaskQueue,
  LOOK_AGAIN_MS,
  type NamedTask,
  type Task,
  type TaskMemories,
  type TaskReport
} from "./taskQueue.ts"

/** How long a question stays open before the one who asks has to ask again. Longer ones can be cut off on the way. */
const ANSWER_LIMIT_MS = 20_000

/** The same for the computer that started the run. It notices a stuck connection by hearing nothing for longer than this. */
export const NEWS_LIMIT_MS = 2000

/** The computer that started the run says at least this often that it is still there. */
export const SIGN_OF_LIFE_MS = 20_000
const SILENCE_LIMIT_MS = SIGN_OF_LIFE_MS * 4

/** The same for a machine, which has far less time. */
export const MACHINE_SIGN_MS = 5000
const MACHINE_SILENCE_MS = MACHINE_SIGN_MS * 4

/** Some tasks of a run, or all of them. */
export interface TaskBatch {
  /** How many came before. The same batch can come again, because the answer to it got lost. */
  from: number
  tasks: readonly NamedTask[]
  isLast: boolean
}

export interface WorkRequest {
  /** Counts up with each request. The same number again means that the answer got lost. */
  number: number
  /** The tasks that this machine has finished, with their answers. */
  answers: readonly (readonly [id: number, text: string, report: TaskReport])[]
  /** Whether it still has work. Then it doesn't wait for more. */
  isAhead: boolean
  /** How many tasks it does at once. */
  pages: number
}

export interface WorkResponse {
  tasks: readonly Task[]
  isFinished: boolean
  /** How long the run probably still takes. */
  leftMs: number
}

/** What a machine has to know before it starts. */
export interface MachinePlan {
  browsers?: readonly BrowserName[]
  /** With how many pages to start at most. Null when nobody knows yet. */
  pages: number | null
}

export interface Preparation {
  /** The name of the stored files. */
  files: string
  /** The name of those that hardly any machine needs. They can still be on their way. */
  later: string
  settings: string
}

/** The Storybook of this run. */
export interface Arrival extends Preparation {
  /** How much of the run's time was over when it had arrived. An older version didn't say. */
  spentMs?: number
}

/** What a farm keeps from a project's last run, to make the next one faster. */
export interface LastRun extends StartMemory {
  tasks: TaskMemories
  /** How long one page would have needed for the last run of everything, and for the last one of only what changed. */
  workMs: { everything?: number; changes?: number }
  /** How many pages a machine had on average. It depends on how much work the project's stories are. */
  pages: number
  // An older version didn't keep any of these.
  /** With how many pages a machine starts at most. Null as long as no machine has stopped because of too many. */
  mostPages?: number | null
  /** How long a machine took until its browser was open. */
  readyMs?: number
  /** How much of the run's time was over when the Storybook had arrived. */
  spentMs?: number
}

export interface RunPlan {
  browserCounts?: BrowserCounts
  /** How long the run should take at most, from the finished Storybook to the last answer. */
  targetMs: number
  /** The most machines that it gets, even if it then takes longer. */
  machines: number
  isPartial: boolean
}

/** How many machines start when nobody knows how much work there is. More can come once the tasks are there. */
const FIRST_MACHINES = 5
const USUAL_PAGES = 2

/** How much of the time goes to the first story and to the last answer. */
const AROUND_MS = 2000

/** The same for sending the Storybook, as long as the farm hasn't measured that. */
const SPENT_GUESS_MS = 1000

/** Of how many requests a machine can still ask for the answer again. It has one on its way for each page, and one more. */
const MOST_REQUESTS = 50

/** How long a machine takes until its browser is open, as long as the farm hasn't measured that. */
const READY_GUESS_MS = 10_000

/** After this many stopped machines with several pages each, those were probably too many. */
const STOPS_TO_NOTICE = 2

/** How many lost machines get another one in their place. If more are lost, the farm itself has a problem. */
const MOST_REPLACED = 5

/** How long to watch before deciding that a run is too slow. */
const WATCH_MS = 5000

/** For how many tasks a farm remembers how long they take. */
const MOST_MEMORIES = 20_000

/** A machine that has got work. */
interface Member {
  /** How many tasks it does at once. */
  pages: number
  /** Since when it has this many pages. */
  since: number
  /** How many pages it had before that, each counted for as long as it was there. */
  pageMs: number
  /** Since when it has work. */
  joinedAt: number
  /** How many of its pages have finished their first task. */
  started: number
}

/** One line of the answers that go back to where the run was started. */
export type AnswerLine = { answer: string } | { problem: string } | { isFinished: true }

/**
 * Brings the machines of one run together with the computer that started it. It only uses what every web platform has, so a
 * farm can put it wherever its machines can reach it. All of it is in memory, because a run takes seconds.
 */
export function createCoordinator(options: {
  plan: RunPlan
  lastRun?: LastRun | null
  /** Starts machines right now. They count up from 0, and a run never uses the same number twice. */
  onNeeded(this: void, machines: readonly number[]): void
  /** Called for a machine that doesn't answer anymore. It can still be running. */
  onSilent?(this: void, machine: number): void
  /** Called when the run is finished, with what the next one can use. */
  onFinished?(this: void, run: LastRun): void
}) {
  const { plan, lastRun, onFinished, onNeeded, onSilent } = options
  const schedule = browserSchedule(plan.browserCounts, plan.machines)
  const startedAt = Date.now()
  /** The machines that haven't stopped. */
  const left = new Set<string>()
  /** When each machine was last heard of. */
  const heardAt = new Map<string, number>()
  /** With how many pages each machine started. */
  const startPages = new Map<string, number>()
  /** The ones that got work. */
  const crew = new Map<string, Member>()
  /** When each machine was told to start, and how long some took until their browser was open. */
  const neededAt = new Map<string, number>()
  const readyAfter: number[] = []
  const starts = createPageStarts(lastRun ?? null)
  /** With how many pages machines start at most. Falls when one stops that had started with several. */
  let mostPages = lastRun?.mostPages ?? null
  let fullStops = 0
  /** When the run probably ends. */
  let endsAt = startedAt + plan.targetMs
  /** The last answers that each machine got, by the number of its request. */
  const given = new Map<string, Map<number, Promise<WorkResponse>>>()
  let count = 0
  /** How many machines the run needs. The others may go. */
  let wanted = 0
  let preparedAt = 0
  /** How much of the run's time is over when the Storybook arrives. */
  let spentMs = lastRun?.spentMs ?? SPENT_GUESS_MS
  let nextReviewAt = 0
  let replaced = 0
  const lines: AnswerLine[] = []
  // They are apart, so that an answer doesn't wake up hundreds of machines that wait for something else.
  const forMachines = createSignal()
  const forClient = createSignal()
  let description: string | null = null
  let preparation: Preparation | null = null
  let isKept = false
  let queue: ReturnType<typeof createTaskQueue> | null = null
  /** Whether the farm knows all tasks of the run. */
  let isComplete = false
  let problem: string | null = null
  let lastSeen = Date.now()

  const isFinished = () => isComplete && queue?.isFinished() === true
  const isOver = () => problem !== null || isFinished()

  function fail(message: string) {
    problem ??= message
    lines.push({ problem })
    forClient.send()
    forMachines.send()
  }

  /** Whether a machine started with one page. One that is still on its way gets as many as are needed then. */
  const hasOnePage = (machine: string) => (startPages.get(machine) ?? 1) === 1

  /**
   * Whether a machine should do a task that could be why others stopped. If no other one has a single page, any of them has
   * to. Those that try it already don't count, because they may not answer anymore.
   */
  const canTest = (machine: string, trying: ReadonlyMap<string, number>) =>
    hasOnePage(machine) ||
    ![...left].some(
      (other) => (!schedule || schedule.together(machine, other)) && hasOnePage(other) && !trying.has(other)
    )

  function lose(machine: string, reason: string) {
    if (!left.delete(machine) || isOver()) {
      return
    }

    crew.delete(machine)

    // More than the run needs can still be on their way. A cloud that has no room for all of them is no problem then.
    const lostBrowser =
      schedule && !schedule.size(machine, left) && (!isComplete || queue?.hasWork(schedule.browsers(machine)))

    const isMissed = lostBrowser || left.size < wanted
    const pages = startPages.get(machine) ?? 1
    // Several pages can simply have been too much for it. This goes by how many it started with, so it ends with machines
    // that start with one. When those stop too, something else is wrong.
    const wasFull = pages > 1
    const cause = queue?.release(machine, { isBlamed: !wasFull })

    if (wasFull) {
      fullStops += 1
    }

    // A cloud sometimes stops a machine for its own reasons. Too many pages stop more than one, and the next start with fewer.
    if (fullStops === STOPS_TO_NOTICE) {
      mostPages = Math.min(mostPages ?? pages, Math.floor(pages / 2))
      fullStops = 0
    }

    if (isMissed) {
      wanted -= 1
    }

    if (cause) {
      fail(`One of the stories stops every machine that captures it. ${reason}\n${cause.text.slice(0, 200)}`)

      return
    }

    if (isMissed && (wasFull || replaced < MOST_REPLACED)) {
      replaced += wasFull ? 0 : 1

      if (schedule) {
        // An idle machine for another browser cannot replace this one.
        wanted += 1
        const replacement = count
        count += 1
        schedule.assign(String(replacement), left, machine)
        left.add(String(replacement))
        startNow([replacement])
      } else {
        addMachines(1)
      }
    } else if (left.size === 0 || lostBrowser) {
      fail(`Every machine of the farm stopped. ${reason}`)
    }

    forMachines.send()
  }

  /** A machine can hang without ever ending. When enough of them do, nobody is left to finish the run. */
  function loseSilent(): void {
    const now = Date.now()

    const silent = [...left].filter((machine) => now - (heardAt.get(machine) ?? now) > MACHINE_SILENCE_MS)

    silent.forEach((machine) => {
      onSilent?.(Number(machine))
      lose(machine, "It didn't answer anymore.")
    })
  }

  /** Waits until `read` returns something. After a while it returns null, and the one who asks has to ask again. */
  async function waitFor<Value>(
    signal: Signal,
    read: () => Value | null,
    { limitMs = ANSWER_LIMIT_MS, everyMs = limitMs }: { limitMs?: number; everyMs?: number } = {}
  ): Promise<Value | null> {
    const end = Date.now() + limitMs

    for (let value = read(); ; value = read()) {
      if (value !== null || Date.now() >= end) {
        return value
      }

      await signal.wait(Math.min(everyMs, end - Date.now()))
    }
  }

  const pagesEach = () =>
    crew.size > 0 ? sumBy([...crew.values()], ({ pages }) => pages) / crew.size : (lastRun?.pages ?? USUAL_PAGES)

  const readyMs = () => (readyAfter.length > 0 ? median(readyAfter) : (lastRun?.readyMs ?? READY_GUESS_MS))

  /** For how long the pages have been working that haven't finished their first task. */
  const startingFor = (members = [...crew.values()]) => {
    const now = Date.now()

    return members.flatMap(({ pages, since, started }) =>
      Array.from({ length: Math.max(0, pages - started) }, () => now - since)
    )
  }

  function describeCrew(browsers?: readonly BrowserName[]): Crew {
    const matches = (machine: string) => !browsers || schedule?.browsers(machine) === browsers
    const members = [...crew].flatMap(([machine, member]) => (matches(machine) ? [member] : []))

    const onTheirWay = [...left]
      .filter((machine) => matches(machine) && !crew.has(machine))
      .slice(0, Math.max(0, wanted - crew.size))

    const now = Date.now()

    return {
      running: sumBy(members, ({ pages, started }) => Math.min(pages, started)),
      starting: [
        ...startingFor(members).map((forMs) => ({ pages: 1, forMs })),
        ...onTheirWay.map((machine) => ({
          pages: pagesEach(),
          forMs: Math.min(0, now - (neededAt.get(machine) ?? now) - readyMs())
        }))
      ],
      starts: starts.whenCold(startingFor())
    }
  }

  /** How many pages a machine had on average. Those that joined near the end count little. */
  function averagePages(): number {
    const now = Date.now()
    const members = [...crew.values()]
    const pageMs = sumBy(members, ({ pageMs: before, pages, since }) => before + pages * (now - since))

    return (
      pageMs /
        Math.max(
          1,
          sumBy(members, ({ joinedAt }) => now - joinedAt)
        ) || pagesEach()
    )
  }

  /** Once machines have had room for more pages, the next ones can start with more again. */
  const nextMostPages = () => mostPages && Math.max(mostPages, Math.floor(averagePages()))

  /**
   * When a slow computer or connection has used up most of the time, only many times the machines could make up for it. So
   * they always plan with a part of the target, and the run takes longer instead.
   */
  const timeForMachines = () => Math.max(plan.targetMs - AROUND_MS - spentMs, plan.targetMs * LEAST_SHARE)

  const timeLeft = () => timeForMachines() - (preparedAt > 0 ? Date.now() - preparedAt : 0)

  const describeLoad = (workMs: number, pageStarts: readonly number[]): Workload => ({
    workMs,
    // New machines can grow beyond the starting pages once they measure the load.
    // A few slow first stories on the current machines should not erase that history.
    pages: Math.min(mostPages ?? Infinity, ((lastRun?.pages ?? pagesEach()) + pagesEach()) / 2),
    withinMs: timeLeft(),
    starts: pageStarts
  })

  function startNow(machines: readonly number[]): void {
    machines.forEach((number) => {
      neededAt.set(String(number), Date.now())
    })

    onNeeded(machines)
  }

  function addMachines(most: number): void {
    const added = Math.min(most, plan.machines - wanted)

    if (added > 0) {
      wanted += added
      // Some can still be there that the tasks hadn't needed so far.
      const numbers = Array.from({ length: Math.max(0, wanted - left.size) }, (_value, index) => count + index)
      count += numbers.length
      numbers.forEach((number) => {
        schedule?.assign(String(number), left)
        left.add(String(number))
      })
      nextReviewAt = Date.now() + WATCH_MS

      if (numbers.length) {
        startNow(numbers)
      }
    }
  }

  // The client needs the planned count when it opens the session. No machine starts until the upload succeeds.
  const workMs = lastRun?.workMs[plan.isPartial ? "changes" : "everything"]

  const initial = Math.min(
    plan.machines,
    Math.max(
      schedule?.minimum ?? 1,
      workMs === undefined ? FIRST_MACHINES : countMachines(describeLoad(workMs, starts.whenCold([])))
    )
  )

  /** Decides again how many machines the run needs, now that more tasks are known. */
  function fitToTasks(tasks: ReturnType<typeof createTaskQueue>): void {
    wanted = left.size
    const missing = countNow(tasks)
    nextReviewAt = Date.now() + WATCH_MS

    if (missing > 0) {
      addMachines(missing)
    } else {
      const initial = starts.whenCold(startingFor())
      const needed = (work: number) => countMachines(describeLoad(work, initial))
      wanted = schedule?.needed(needed, left) ?? Math.min(wanted, needed(tasks.workLeftMs()))
    }

    guessEnd(tasks)
  }

  /** Adds machines if the run would take too long. */
  function review(tasks: ReturnType<typeof createTaskQueue>): void {
    const now = Date.now()

    if (now >= nextReviewAt) {
      nextReviewAt = now + 1000

      if (schedule) {
        wanted = left.size
      }

      addMachines(countNow(tasks))
      guessEnd(tasks)
    }
  }

  function guessEnd(tasks: ReturnType<typeof createTaskQueue>): void {
    const leftMs = tasks.workLeftMs() / Math.max(1, wanted * pagesEach() * BUSY_SHARE)
    endsAt = Date.now() + Math.max(timeLeft(), leftMs)
  }

  /** How many machines are missing now. */
  function countNow(tasks: ReturnType<typeof createTaskQueue>): number {
    const cold = starts.whenCold(startingFor())

    const missing = (work: number, browsers?: readonly BrowserName[]) =>
      countMissing(describeLoad(work, cold), describeCrew(browsers), readyMs())

    return schedule?.missing(tasks.workLeftMs, tasks.countLeft, missing, left) ?? missing(tasks.workLeftMs())
  }

  /** Gives the same answer to the same request, because the tasks in a lost one would otherwise never be done. */
  function workOnce(machine: string, request: WorkRequest): Promise<WorkResponse> {
    const known = given.get(machine) ?? new Map<number, Promise<WorkResponse>>()
    const response = known.get(request.number) ?? work(machine, request)
    known.set(request.number, response)
    known.delete(request.number - MOST_REQUESTS)
    given.set(machine, known)

    return response
  }

  async function work(machine: string, { answers, isAhead, pages }: WorkRequest): Promise<WorkResponse> {
    const member = crew.get(machine)

    for (const [id, answer, report] of answers) {
      if (queue?.finish(machine, id, report)) {
        lines.push({ answer })
      }

      if (report.isFirst && member) {
        member.started += 1
      }

      starts.note(report)
    }

    if (answers.length > 0) {
      forClient.send()
    }

    if (queue && answers.length > 0) {
      review(queue)
    }

    if (queue && isFinished()) {
      forMachines.send()
      keepForNextRun(queue)
    }

    const findWork = (): WorkResponse | null => {
      // A question can still be open when the machine that asked has stopped. Others have to do its work then.
      if (isOver() || !left.has(machine)) {
        return { tasks: [], isFinished: true, leftMs: 0 }
      }

      if (!queue) {
        return null
      }

      // The first ones to ask are the ones that are ready. The others wait until it's sure that nobody needs them.
      const browsers = schedule?.browsers(machine)

      if (browsers && isComplete && !isAhead && !queue.hasWork(browsers)) {
        left.delete(machine)
        crew.delete(machine)
        wanted = Math.min(wanted, left.size)

        return { tasks: [], isFinished: true, leftMs: 0 }
      }

      if (!crew.has(machine) && (schedule?.hasEnough(machine, crew.keys()) ?? crew.size >= wanted)) {
        if (!isComplete) {
          return null
        }

        left.delete(machine)

        return { tasks: [], isFinished: true, leftMs: 0 }
      }

      crew.set(machine, withPages(crew.get(machine), pages))

      const tasks = queue.take(machine, {
        isAhead,
        pages,
        canTest: (trying) => canTest(machine, trying),
        ...(browsers && { browsers }),
        workers: (schedule?.size(machine, left) ?? wanted) * pagesEach()
      })

      return tasks.length > 0 ? { tasks, isFinished: false, leftMs: endsAt - Date.now() } : null
    }

    const response = isAhead ? findWork() : await waitFor(forMachines, findWork, { everyMs: LOOK_AGAIN_MS })

    return response ?? { tasks: [], isFinished: false, leftMs: endsAt - Date.now() }
  }

  function keepForNextRun(finished: ReturnType<typeof createTaskQueue>) {
    if (preparation && !isKept) {
      isKept = true
      const tasks = finished.memories()
      // A run of only what changed doesn't make the farm forget the other stories. The oldest ones go in the end.
      const all = [...Object.entries(lastRun?.tasks ?? {}).filter(([name]) => !tasks[name]), ...Object.entries(tasks)]
      const workMs = { ...lastRun?.workMs, [plan.isPartial ? "changes" : "everything"]: finished.nextWorkMs() }
      onFinished?.({
        workMs,
        pages: averagePages(),
        mostPages: nextMostPages(),
        readyMs: Math.round(readyMs()),
        spentMs,
        ...starts.remember(),
        tasks: Object.fromEntries(all.slice(-MOST_MEMORIES))
      })
    }
  }

  /** Waits for answers that the client doesn't have yet, and returns all of them. */
  async function readAnswers(from: number): Promise<Response> {
    const hasNews = () => (from < lines.length || isFinished() ? true : null)
    const isThere = await waitFor(forClient, hasNews, { limitMs: NEWS_LIMIT_MS })

    if (!isThere) {
      return empty()
    }

    const next: AnswerLine[] = [...lines.slice(from), ...(isFinished() ? [{ isFinished: true } as const] : [])]

    return new Response(await compressText(next.map((line) => JSON.stringify(line)).join("\n")), {
      headers: { "content-type": "application/gzip" }
    })
  }

  return {
    /** How many machines the run needs, as far as that is known. */
    machines: () => (preparation ? wanted : initial),
    /** Call this when a machine has stopped, or never started. */
    lose,
    /** Whether the machines have nothing left to do. */
    isOver,
    /** Whether the computer that started the run has been silent for so long that it must be gone. */
    isAbandoned: () => Date.now() - lastSeen > SILENCE_LIMIT_MS,
    /** Answers a machine. */
    async answerMachine(machine: string, request: Request): Promise<Response> {
      heardAt.set(machine, Date.now())

      switch (routeOf(request)) {
        case "POST /alive": {
          return empty()
        }

        case "POST /ready": {
          // Let the first machine measure its load and add pages before asking for more machines.
          if (!readyAfter.length) {
            nextReviewAt = Date.now() + WATCH_MS
          }

          readyAfter.push(Date.now() - (neededAt.get(machine) ?? Date.now()))
          const text = await request.text()
          description ??= schedule ? schedule.ready(machine, text) : text
          forClient.send()

          return empty()
        }

        case "GET /preparation": {
          return answerWith(await waitFor(forMachines, () => preparation))
        }

        case "GET /plan": {
          const testers = [...left].filter(
            (other) => (!schedule || schedule.together(machine, other)) && startPages.get(other) === 1
          ).length

          const pages = (queue?.suspectCount() ?? 0) > testers ? 1 : mostPages
          startPages.set(machine, pages ?? USUAL_PAGES)

          return answerWith({
            ...(schedule && { browsers: schedule.browsers(machine) }),
            pages
          } satisfies MachinePlan)
        }

        case "POST /work": {
          return answerWith(await workOnce(machine, await request.json()))
        }

        case "POST /problem": {
          lose(machine, await request.text())

          return empty()
        }

        default: {
          return new Response(null, { status: 404 })
        }
      }
    },
    /** Answers the computer that started the run. */
    async answerClient(request: Request): Promise<Response> {
      lastSeen = Date.now()

      if (!isOver()) {
        loseSilent()
      }

      switch (routeOf(request)) {
        case "POST /alive": {
          return empty()
        }

        case "GET /machine": {
          const found = await waitFor(forClient, () => problem ?? description)

          return problem ? new Response(problem, { status: 500 }) : answerWith(found)
        }

        case "PUT /preparation": {
          const { spentMs: spent, ...arrived }: Arrival = await request.json()

          // A lost acknowledgement can cause the client to send the same request again.
          if (preparation) {
            return empty()
          }

          preparation = arrived
          spentMs = spent ?? spentMs
          preparedAt = Date.now()
          addMachines(initial)
          forMachines.send()

          return empty()
        }

        case "PUT /tasks": {
          if (!preparation) {
            return new Response(null, { status: 409 })
          }

          const { from, isLast, tasks }: TaskBatch = JSON.parse(await decompressText(await request.blob()))
          queue ??= createTaskQueue([], lastRun?.tasks)

          if (from === queue.count()) {
            queue.add(tasks)
            isComplete ||= isLast
            fitToTasks(queue)
          }

          // The last ones can turn out to be none, after all others are done.
          if (isFinished()) {
            keepForNextRun(queue)
          }

          forMachines.send()
          forClient.send()

          return empty()
        }

        case "GET /answers": {
          const from = Number(new URL(request.url).searchParams.get("from"))

          return readAnswers(from)
        }

        default: {
          return new Response(null, { status: 404 })
        }
      }
    }
  }
}

export type Coordinator = ReturnType<typeof createCoordinator>

/** The method and the last part of the path, such as `POST /work`. What comes before it depends on the farm. */
function routeOf(request: Request): string {
  const { pathname } = new URL(request.url)

  return `${request.method} ${pathname.slice(pathname.lastIndexOf("/"))}`
}

/** Without a value, the one who asks has to ask again. */
function answerWith<Value>(value: Value | null): Response {
  return value === null ? empty() : Response.json(value)
}

const empty = () => new Response(null, { status: 204 })

/** Notes how many pages a machine has now. */
function withPages(before: Member | undefined, pages: number): Member {
  const now = Date.now()

  if (!before) {
    return { pages, since: now, pageMs: 0, joinedAt: now, started: 0 }
  }

  return pages === before.pages
    ? before
    : { ...before, pages, since: now, pageMs: before.pageMs + before.pages * (now - before.since) }
}

type Signal = ReturnType<typeof createSignal>

/** Wakes up everyone who waits. */
function createSignal() {
  let wake: (() => void)[] = []

  return {
    send() {
      const waiting = wake
      wake = []
      waiting.forEach((run) => run())
    },
    wait: (limitMs: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, limitMs)
        wake.push(() => {
          clearTimeout(timer)
          resolve()
        })
      })
  }
}
