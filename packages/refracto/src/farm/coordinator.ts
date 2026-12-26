import { createTaskQueue, LOOK_AGAIN_MS, type Task } from "./taskQueue.ts"

/** How long a question stays open before the one who asks has to ask again. Longer ones can be cut off on the way. */
const ANSWER_LIMIT_MS = 20_000

/** The computer that started the run says at least this often that it is still there. */
export const SIGN_OF_LIFE_MS = 20_000
const SILENCE_LIMIT_MS = SIGN_OF_LIFE_MS * 4

export interface WorkRequest {
  /** The tasks that this machine finished since it last asked, with their answers. */
  answers: readonly (readonly [id: number, text: string])[]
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

/** One line of the answers that go back to where the run was started. */
export type AnswerLine = { answer: string } | { problem: string } | { isFinished: true }

/**
 * Brings the machines of one run together with the computer that started it. It only uses what every web platform has, so a
 * farm can put it wherever its machines can reach it. All of it is in memory, because a run takes seconds.
 */
export function createCoordinator(options: {
  machines: number
  workersEach: number
  /** What the project sent for its last run. */
  lastPreparation?: Preparation | null
  /** Called with what this run sends, to keep it for the next one. */
  onPrepared?(preparation: Preparation): void
}) {
  const { machines, workersEach, lastPreparation, onPrepared } = options
  const left = new Set(Array.from({ length: machines }, (_value, index) => String(index)))
  const lines: AnswerLine[] = []
  // They are apart, so that an answer doesn't wake up hundreds of machines that wait for something else.
  const forMachines = createSignal()
  const forClient = createSignal()
  let description: string | null = null
  let preparation: Preparation | null = null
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

    const cause = queue?.release(machine)

    if (cause) {
      fail(`One of the stories stops every machine that captures it. ${reason}\n${cause.text.slice(0, 200)}`)
    } else if (left.size === 0) {
      fail(`Every machine of the farm stopped. ${reason}`)
    }

    forMachines.send()
  }

  /** Waits until `read` returns something. After a while it returns null, and the one who asks has to ask again. */
  async function waitFor<Value>(
    signal: Signal,
    read: () => Value | null,
    everyMs = ANSWER_LIMIT_MS
  ): Promise<Value | null> {
    const end = Date.now() + ANSWER_LIMIT_MS

    for (let value = read(); ; value = read()) {
      if (value !== null || Date.now() >= end) {
        return value
      }

      await signal.wait(Math.min(everyMs, end - Date.now()))
    }
  }

  async function work(machine: string, { answers }: WorkRequest): Promise<WorkResponse> {
    for (const [id, answer] of answers) {
      if (queue?.finish(machine, id)) {
        lines.push({ answer })
      }
    }

    if (answers.length > 0) {
      forClient.send()
    }

    if (queue?.isFinished()) {
      forMachines.send()
    }

    const response = await waitFor(
      forMachines,
      (): WorkResponse | null => {
        if (problem || queue?.isFinished()) {
          return { tasks: [], isFinished: true }
        }

        const tasks = queue?.take(machine, left.size * workersEach) ?? []

        return tasks.length > 0 ? { tasks, isFinished: false } : null
      },
      LOOK_AGAIN_MS
    )

    return response ?? { tasks: [], isFinished: false }
  }

  function streamLines(from: number): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder()
    let position = from

    return new ReadableStream({
      async pull(controller) {
        lastSeen = Date.now()
        const isThere = await waitFor(forClient, () => (position < lines.length || queue?.isFinished() ? true : null))

        if (!isThere) {
          // An empty line keeps the connection open.
          controller.enqueue(encoder.encode("\n"))

          return
        }

        const isLast = queue?.isFinished() === true
        const next: AnswerLine[] = [...lines.slice(position), ...(isLast ? [{ isFinished: true } as const] : [])]
        position = lines.length
        controller.enqueue(encoder.encode(next.map((line) => `${JSON.stringify(line)}\n`).join("")))

        if (next.some((line) => !("answer" in line))) {
          controller.close()
        }
      }
    })
  }

  return {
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
          return answerWith(lastPreparation ?? null)
        }

        case "POST /work": {
          return answerWith(await work(machine, await request.json()))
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
          const sent: Preparation = await request.json()
          preparation = sent
          onPrepared?.(sent)
          forMachines.send()

          return empty()
        }

        case "PUT /tasks": {
          // Sending them again after a lost connection must not start the run again.
          queue ??= createTaskQueue(await request.json())

          forMachines.send()
          forClient.send()

          return empty()
        }

        case "GET /answers": {
          const from = Number(new URL(request.url).searchParams.get("from"))

          return new Response(streamLines(from), { headers: { "content-type": "application/x-ndjson" } })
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
