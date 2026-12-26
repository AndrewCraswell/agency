import type { Preparation, WorkRequest, WorkResponse } from "./coordinator.ts"
import type { Send } from "./httpObjects.ts"
import type { Task, TaskReport } from "./taskQueue.ts"

const ATTEMPTS = 5
const PAUSE_MS = 100

/** Connects a machine of a farm with its run. `onTasks` gets each task as soon as it is there, before its turn. */
export function connectToRun(
  address: string,
  {
    isWarmUpUseless,
    onTasks,
    pages
  }: {
    onTasks(this: void, tasks: readonly Task[]): void
    pages(this: void): number
    isWarmUpUseless(this: void): boolean
  }
) {
  const ready: Task[] = []
  let asked = 0
  let isFinished = false
  let roundTripMs = 0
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
        pages: pages(),
        isWarmUpUseless: isWarmUpUseless()
      } satisfies WorkRequest)
    )

    const work: WorkResponse = await response.json()

    // Without any work, the farm keeps the question open on purpose.
    if (request.isAhead) {
      roundTripMs = Date.now() - askedAt
    }

    onTasks(work.tasks)
    ready.push(...work.tasks)
    isFinished ||= work.isFinished
  }

  return {
    send,
    /** How long the farm took for the last answer that it gave at once. */
    roundTripMs: () => roundTripMs,
    sayReady: (description: string) => post("/ready", description),
    sayProblem: (message: string) => post("/problem", message),
    /** Returns what the project's last run used. Null for its first run. */
    async readLastPreparation(): Promise<Preparation | null> {
      const response = await send("/run/last-preparation")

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
        await Promise.race([ask({ answers: [], isAhead: false }), failure.promise])
      }

      return ready.shift() ?? null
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
