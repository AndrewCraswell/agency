import { sumBy } from "es-toolkit"
import { compressText, decompressText } from "./compressedText.ts"
import { countMachines, countMissing, LATE_START_MS, type Workload } from "./machinePlan.ts"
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

export interface WorkRequest {
  /** Counts up with each request. The same number again means that the answer got lost. */
  number: number
  /** The tasks that this machine has finished, with their answers. */
  answers: readonly (readonly [id: number, text: string, report: TaskReport])[]
  /** Whether it still has work. Then it doesn't wait for more. */
  isAhead: boolean
  /** How many tasks it does at once. */
  pages: number
  /** Whether warming up took long, and most of the code was new after that. */
  isWarmUpUseless: boolean
}

export interface WorkResponse {
  tasks: readonly Task[]
  isFinished: boolean
}

export interface Preparation {
  /** The name of the stored files. */
  files: string
  settings: string
}

/** What a farm keeps from a project's last run, to make the next one faster. */
export interface LastRun {
  preparation: Preparation
  /** How long the machines had been wanted before the Storybook came. */
  waitedMs: number
  tasks: TaskMemories
  /** How long one page would have needed for the last run of everything, and for the last one of only what changed. */
  workMs: { everything?: number; changes?: number }
  /** How many pages of a machine were at work on average. It depends on how much work the project's stories are. */
  pages: number
  /** How much longer a page took for its first story than for others. An older version didn't keep that. */
  startMs?: number
  /** How many more runs go without a warm-up. An older version didn't keep that. */
  runsWithoutWarmUp?: number
}

export interface RunPlan {
  /** How long the run should take at most, from the finished Storybook to the last answer. */
  targetMs: number
  /** The most machines that it gets, even if it then takes longer. */
  machines: number
  isPartial: boolean
}

/** How many machines start when nobody knows how much work there is. More can come once the tasks are there. */
const FIRST_MACHINES = 5
const USUAL_PAGES = 2

/** How much of the time goes to sending the Storybook, to the first story, and to the last answer. */
const AROUND_MS = 3000

/** Of how many requests a machine can still ask for the answer again. It has one on its way for each page, and one more. */
const MOST_REQUESTS = 50

/** How many runs go without a warm-up after a useless one. Then the farm tries again, because a project can change. */
const RUNS_WITHOUT_WARM_UP = 10

/** How many lost machines get another one in their place. If more are lost, the farm itself has a problem. */
const MOST_REPLACED = 5

/** How long to watch before deciding that a run is too slow. New machines take longer until they show how fast they are. */
const WATCH_MS = 5000
const WATCH_NEW_MS = LATE_START_MS + 2000

/** For how many tasks a farm remembers how long they take. */
const MOST_MEMORIES = 20_000

/** One line of the answers that go back to where the run was started. */
export type AnswerLine = { answer: string } | { problem: string } | { isFinished: true }

/**
 * Brings the machines of one run together with the computer that started it. It only uses what every web platform has, so a
 * farm can put it wherever its machines can reach it. All of it is in memory, because a run takes seconds.
 */
export function createCoordinator(options: {
  plan: RunPlan
  lastRun?: LastRun | null
  /** Starts machines. They count up from 0, and a run never uses the same number twice. */
  onNeeded(this: void, machines: readonly number[]): void
  /** Called when the run is finished, with what the next one can use. */
  onFinished?(this: void, run: LastRun): void
}) {
  const { plan, lastRun, onFinished, onNeeded } = options
  const startedAt = Date.now()
  /** The machines that haven't stopped. */
  const left = new Set<string>()
  /** The ones that had no time to warm up, so their first tasks take longer than usual. */
  const late = new Set<string>()
  /** The ones that got work, with how many tasks each does at once. */
  const crew = new Map<string, number>()
  /** How long pages took for their first task, and which one that was. */
  const firsts: { id: number; ms: number }[] = []
  /** How long all pages together have worked, and since when. */
  let workedMs = 0
  let workingSince = 0
  /** How many pages each machine starts with. Some get more later. */
  let fewestPages = Infinity
  const pausedFor = lastRun?.runsWithoutWarmUp ?? 0
  let wasWarmUpUseless = false
  /** The last answers that each machine got, by the number of its request. */
  const given = new Map<string, Map<number, Promise<WorkResponse>>>()
  let count = 0
  /** How many machines the run needs. The others may go. */
  let wanted = 0
  let preparedAt = 0
  let nextReviewAt = 0
  let replaced = 0
  const lines: AnswerLine[] = []
  // They are apart, so that an answer doesn't wake up hundreds of machines that wait for something else.
  const forMachines = createSignal()
  const forClient = createSignal()
  let description: string | null = null
  let preparation: Preparation | null = null
  let waitedMs = 0
  let isKept = false
  let queue: ReturnType<typeof createTaskQueue> | null = null
  let problem: string | null = null
  let lastSeen = Date.now()

  function fail(message: string) {
    problem ??= message
    lines.push({ problem })
    forClient.send()
    forMachines.send()
  }

  function lose(machine: string, reason: string) {
    if (!left.delete(machine) || problem || queue?.isFinished()) {
      return
    }

    // One that the run doesn't need goes on its own.
    const isMissed = crew.delete(machine) || crew.size < wanted

    if (isMissed) {
      wanted -= 1
    }

    const cause = queue?.release(machine)

    if (cause) {
      fail(`One of the stories stops every machine that captures it. ${reason}\n${cause.text.slice(0, 200)}`)

      return
    }

    if (isMissed && replaced < MOST_REPLACED) {
      replaced += 1
      addMachines(1)
    } else if (left.size === 0) {
      fail(`Every machine of the farm stopped. ${reason}`)
    }

    forMachines.send()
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
    crew.size > 0 ? sumBy([...crew.values()], (pages) => pages) / crew.size : (lastRun?.pages ?? USUAL_PAGES)

  /** How much longer a page needs for its first story, in this run if that is known already, or in the last one. */
  function startMs(): number {
    const tasks = queue

    if (!tasks || firsts.length === 0) {
      return lastRun?.startMs ?? 0
    }

    // The slowest stories come first, so what they always take is no sign of a slow start.
    return Math.max(0, median(firsts.map(({ id, ms }) => ms - tasks.expectedMs(id))))
  }

  /** How many pages of a machine were at work on average. Those that joined near the end count little. */
  function pagesAtWork(): number {
    const average = workedMs / Math.max(1, crew.size * (Date.now() - workingSince))

    return Math.min(pagesEach(), Math.max(fewestPages, average))
  }

  const timeLeft = () => plan.targetMs - AROUND_MS - (preparedAt > 0 ? Date.now() - preparedAt : 0)

  const describeLoad = (workMs: number): Workload => ({
    workMs,
    pages: pagesEach(),
    withinMs: timeLeft(),
    startMs: startMs()
  })

  function addMachines(most: number): void {
    const added = Math.min(most, plan.machines - wanted)

    if (added > 0) {
      const numbers = Array.from({ length: added }, (_value, index) => count + index)
      count += added
      wanted += added
      numbers.forEach((number) => {
        left.add(String(number))

        if (preparedAt > 0) {
          late.add(String(number))
        }
      })
      nextReviewAt = Date.now() + (added > wanted / 2 ? WATCH_NEW_MS : WATCH_MS)
      onNeeded(numbers)
    }
  }

  /** Decides before the Storybook is there how many machines to start. */
  function startMachines(): void {
    const workMs = lastRun?.workMs[plan.isPartial ? "changes" : "everything"]

    addMachines(workMs === undefined ? FIRST_MACHINES : countMachines(describeLoad(workMs)))
  }

  /** Now that the tasks are known, sends machines home that the run doesn't need, or adds some. */
  function fitToTasks(tasks: ReturnType<typeof createTaskQueue>): void {
    const load = describeLoad(tasks.workLeftMs())
    const missing = countMissing(load, wanted)
    nextReviewAt = Date.now() + WATCH_MS

    if (missing > 0) {
      addMachines(missing)
    } else {
      wanted = Math.min(wanted, countMachines(load))
    }
  }

  /** Adds machines if the run would take too long. */
  function review(tasks: ReturnType<typeof createTaskQueue>): void {
    const now = Date.now()

    if (now >= nextReviewAt) {
      nextReviewAt = now + 1000
      addMachines(countMissing(describeLoad(tasks.workLeftMs()), wanted))
    }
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

  async function work(
    machine: string,
    { answers, isAhead, isWarmUpUseless, pages }: WorkRequest
  ): Promise<WorkResponse> {
    wasWarmUpUseless ||= isWarmUpUseless

    for (const [id, answer, report] of answers) {
      if (queue?.finish(machine, id, report, { isUsual: !late.has(machine) })) {
        lines.push({ answer })
      }

      workedMs += report.ms

      // One that comes late also had to start its browser, which the plan already counts.
      if (report.isFirst && !late.has(machine)) {
        firsts.push({ id, ms: report.ms })
      }
    }

    if (answers.length > 0) {
      forClient.send()
    }

    if (queue && answers.length > 0) {
      review(queue)
    }

    if (queue?.isFinished()) {
      forMachines.send()
      keepForNextRun(queue.memories())
    }

    const findWork = (): WorkResponse | null => {
      // A question can still be open when the machine that asked has stopped. Others have to do its work then.
      if (problem || queue?.isFinished() || !left.has(machine)) {
        return { tasks: [], isFinished: true }
      }

      if (!queue) {
        return null
      }

      // The first ones to ask are the ones that are ready.
      if (!crew.has(machine) && crew.size >= wanted) {
        return { tasks: [], isFinished: true }
      }

      crew.set(machine, pages)
      workingSince ||= Date.now()
      fewestPages = Math.min(fewestPages, pages)
      const tasks = queue.take(machine, { isAhead, pages, workers: wanted * pagesEach() })

      return tasks.length > 0 ? { tasks, isFinished: false } : null
    }

    const response = isAhead ? findWork() : await waitFor(forMachines, findWork, { everyMs: LOOK_AGAIN_MS })

    return response ?? { tasks: [], isFinished: false }
  }

  function keepForNextRun(tasks: TaskMemories) {
    if (preparation && !isKept) {
      isKept = true
      // A run of only what changed doesn't make the farm forget the other stories. The oldest ones go in the end.
      const all = [...Object.entries(lastRun?.tasks ?? {}).filter(([name]) => !tasks[name]), ...Object.entries(tasks)]
      const workMs = { ...lastRun?.workMs, [plan.isPartial ? "changes" : "everything"]: queue?.nextWorkMs() }
      onFinished?.({
        preparation,
        waitedMs,
        workMs,
        pages: pagesAtWork(),
        startMs: Math.round(startMs()),
        runsWithoutWarmUp: wasWarmUpUseless ? RUNS_WITHOUT_WARM_UP : Math.max(0, pausedFor - 1),
        tasks: Object.fromEntries(all.slice(-MOST_MEMORIES))
      })
    }
  }

  /** Waits for answers that the client doesn't have yet, and returns all of them. */
  async function readAnswers(from: number): Promise<Response> {
    const hasNews = () => (from < lines.length || queue?.isFinished() ? true : null)
    const isThere = await waitFor(forClient, hasNews, { limitMs: NEWS_LIMIT_MS })

    if (!isThere) {
      return empty()
    }

    const next: AnswerLine[] = [...lines.slice(from), ...(queue?.isFinished() ? [{ isFinished: true } as const] : [])]

    return new Response(await compressText(next.map((line) => JSON.stringify(line)).join("\n")), {
      headers: { "content-type": "application/gzip" }
    })
  }

  startMachines()

  return {
    /** How many machines the run needs, as far as that is known. */
    machines: () => wanted,
    /** Call this when a machine has stopped, or never started. */
    lose,
    /** Whether the machines have nothing left to do. */
    isOver: () => problem !== null || queue?.isFinished() === true,
    /** Whether the computer that started the run has been silent for so long that it must be gone. */
    isAbandoned: () => Date.now() - lastSeen > SILENCE_LIMIT_MS,
    /** Answers a machine. */
    async answerMachine(machine: string, request: Request): Promise<Response> {
      switch (routeOf(request)) {
        case "POST /ready": {
          description ??= await request.text()
          forClient.send()

          return empty()
        }

        case "GET /preparation": {
          return answerWith(await waitFor(forMachines, () => preparation))
        }

        case "GET /last-preparation": {
          return answerWith(pausedFor > 0 ? null : (lastRun?.preparation ?? null))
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

      switch (routeOf(request)) {
        case "POST /alive": {
          return empty()
        }

        case "GET /machine": {
          const found = await waitFor(forClient, () => problem ?? description)

          return problem ? new Response(problem, { status: 500 }) : answerWith(found)
        }

        case "PUT /preparation": {
          preparation = await request.json()
          preparedAt = Date.now()
          waitedMs = preparedAt - startedAt
          forMachines.send()

          return empty()
        }

        case "PUT /tasks": {
          const tasks: NamedTask[] = JSON.parse(await decompressText(await request.blob()))

          // Sending them again after a lost connection must not start the run again.
          if (!queue) {
            queue = createTaskQueue(tasks, lastRun?.tasks)
            fitToTasks(queue)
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

const median = (values: readonly number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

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
