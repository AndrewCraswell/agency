import type { Preparation, WorkRequest, WorkResponse } from "./coordinator.ts"
import type { Send } from "./httpObjects.ts"
import type { Task } from "./taskQueue.ts"

const ATTEMPTS = 5
const PAUSE_MS = 100

/** Connects a machine of a farm with its run. */
export function connectToRun(address: string) {
  const ready: Task[] = []
  let answers: WorkRequest["answers"][number][] = []
  let isFinished = false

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

  async function askForWork() {
    const body: WorkRequest = { answers }
    answers = []
    const response = await post("/work", JSON.stringify(body))
    const work: WorkResponse = await response.json()
    ready.push(...work.tasks)
    isFinished ||= work.isFinished
  }

  return {
    send,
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
      }
    },
    /** Returns the next task, or null when the run is finished. */
    async next(): Promise<Task | null> {
      while (ready.length === 0 && !isFinished) {
        await askForWork()
      }

      return ready.shift() ?? null
    },
    /** Goes out with the next question for work. */
    answer: (id: number, text: string) => void answers.push([id, text])
  }
}
