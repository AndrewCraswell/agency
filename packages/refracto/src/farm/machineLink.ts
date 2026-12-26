import type { MachinePlan, Preparation, WorkRequest, WorkResponse } from "./coordinator.ts"
import type { Send } from "./httpObjects.ts"
import type { Task, TaskReport } from "./taskQueue.ts"

const ATTEMPTS = 5
const PAUSE_MS = 100

/** Connects a machine of a farm with its run. `onTasks` gets each task as soon as it is there, before its turn. */
export function connectToRun(
  address: string,
  { onTasks, pages }: { onTasks(this: void, tasks: readonly Task[]): void; pages(this: void): number }
) {
  const ready: Task[] = []
  let asked = 0
  let isFinished = false
  let roundTripMs = 0
  let endsAt = Infinity
  let retried = Promise.withResolvers<void>()
  /** An answer that doesn't arrive stops the machine. Another one then does its tasks. */
  const failure = Promise.withResolvers<never>()
  failure.promise.catch(() => undefined)

  const send: Send = async (path, request) => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const response = await fetch(new URL(path, address), request)

        if (response.status < 500 || attempt === ATTEMPTS) {
          return response
        }
      } catch (error) {
        if (attempt === ATTEMPTS) {
          throw error
        }
      }

      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * 2 ** attempt))
    }
  }

  const post = (path: string, body: string) => send(`/run${path}`, { method: "POST", body })

  async function ask(request: Pick<WorkRequest, "answers" | "isAhead">) {
    const askedAt = Date.now()
    asked += 1

    const response = await post(
      "/work",
      JSON.stringify({
        ...request,
        number: asked,
        pages: pages()
      } satisfies WorkRequest)
    )

    const work: WorkResponse = await response.json()

    // Without any work, the farm keeps the question open on purpose.
    if (request.isAhead) {
      roundTripMs = Date.now() - askedAt
    }

    endsAt = Date.now() + work.leftMs
    onTasks(work.tasks)
    ready.push(...work.tasks)
    isFinished ||= work.isFinished
  }

  return {
    send,
    /** How long the farm took for the last answer that it gave at once. */
    roundTripMs: () => roundTripMs,
    /** How long the run probably still takes. */
    leftMs: () => endsAt - Date.now(),
    sayReady: (description: string) => post("/ready", description),
    /** Says that this machine is still there. The farm gives up on one that it doesn't hear of. */
    sayAlive: () => fetch(new URL("/run/alive", address), { method: "POST" }).catch(() => undefined),
    sayProblem: (message: string) => post("/problem", message),
    /** Returns what this machine has to know before it starts. Null when the farm is too old to say. */
    async readPlan(): Promise<MachinePlan | null> {
      const response = await send("/run/plan")

      return response.status === 200 ? response.json() : null
    },
    async waitForPreparation(): Promise<Preparation> {
      for (;;) {
        const response = await send("/run/preparation")

        if (response.status === 200) {
          return response.json()
        }

        // The farm has lost this run, or doesn't answer. Asking on would keep this machine running for nothing.
        if (!response.ok) {
          throw new Error(`The farm answered with ${response.status}.`)
        }
      }
    },
    /** Returns the next task, or null when the run is finished. */
    async next(): Promise<Task | null> {
      while (ready.length === 0 && !isFinished) {
        await Promise.race([ask({ answers: [], isAhead: false }), failure.promise, retried.promise])
      }

      return ready.shift() ?? null
    },
    /** Does a task once more before all others. */
    retry(this: void, task: Task): void {
      ready.unshift(task)
      retried.resolve()
      retried = Promise.withResolvers()
    },
    /**
     * Sends the answer to a task as soon as `isSaved` resolves. The farm answers with more work, so there is some when this
     * machine is free again.
     */
    answer(id: number, text: string, { isSaved, report }: { isSaved: Promise<void>; report: TaskReport }) {
      isSaved.then(() => ask({ answers: [[id, text, report]], isAhead: true })).catch(failure.reject)
    }
  }
}
