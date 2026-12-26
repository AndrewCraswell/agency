import { imagesIn } from "../adapters/objectStorage.ts"
import type { CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import { hashBytes } from "../hash.ts"
import { SIGN_OF_LIFE_MS, type AnswerLine, type Preparation } from "./coordinator.ts"
import { githubIdentity } from "./githubIdentity.ts"
import { httpObjects, type FarmObjects, type Send } from "./httpObjects.ts"

const BINARY = "application/octet-stream"

/** How often to try again when the connection to the farm breaks. */
const ATTEMPTS = 4
const PAUSE_MS = 250

export interface FarmOptions {
  /** Where the farm is, such as `https://farm.example.com`. */
  address: string
  /** The farm's key. A workflow on GitHub doesn't need one, because GitHub itself says which repository it belongs to. */
  key?: string
}

/** Where a farm keeps the files that a run brings along. Each has its own content as its name. */
export const fileKey = (hash: string) => `files/${hash}`

/** Uses the farm at this address. It works the same for every cloud, because each one's farm answers the same questions. */
export function farmAt({ address, key }: FarmOptions): CaptureFarm {
  const authorize = key ? async () => `Bearer ${key}` : githubIdentity(address)

  const send: Send = async (path, request = {}) =>
    fetch(new URL(path, address), {
      ...request,
      headers: { ...request.headers, authorization: await authorize() }
    })

  const objects = httpObjects(address, retrying(send))

  return {
    name: address,
    images: imagesIn(objects),
    async open({ project, machines, program }) {
      const name = hashBytes(program)

      // The machines ask for the program once they have started, so nobody has to wait for either of these.
      const [response] = await Promise.all([
        send("/runs", { method: "POST", body: JSON.stringify({ project, machines, program: name }) }),
        saveFile(objects, name, program)
      ])

      const { id }: { id: string } = JSON.parse(await readAnswer(response))
      const ask: Send = (path, request) => send(`/runs/${id}${path}`, request)

      return openSession({ ask, objects, machines })
    }
  }
}

function openSession({ ask, objects, machines }: { ask: Send; objects: FarmObjects; machines: number }): FarmSession {
  const askSafely = retrying(ask)
  // Building the Storybook can take minutes, and the farm hears nothing else during that time.
  const signs = setInterval(() => void ask("/alive", { method: "POST" }).catch(() => undefined), SIGN_OF_LIFE_MS)
  signs.unref()

  return {
    machines,
    async waitForMachine() {
      for (;;) {
        const answer = await readAnswer(await askSafely("/machine"))

        if (answer !== "") {
          return JSON.parse(answer)
        }
      }
    },
    async prepare({ files, settings }) {
      const name = hashBytes(files)
      await saveFile(objects, name, files)
      const body = JSON.stringify({ files: name, settings } satisfies Preparation)
      await readAnswer(await askSafely("/preparation", { method: "PUT", body }))
    },
    async *share(tasks) {
      await readAnswer(await askSafely("/tasks", { method: "PUT", body: JSON.stringify(tasks) }))
      let received = 0

      for (let failures = 0; ;) {
        try {
          for await (const line of readLines(await ask(`/answers?from=${received}`))) {
            if ("problem" in line) {
              throw new FarmProblem(line.problem)
            }

            if ("isFinished" in line) {
              return
            }

            received += 1
            failures = 0
            yield line.answer
          }
        } catch (error) {
          failures += 1

          if (error instanceof FarmProblem || failures === ATTEMPTS) {
            throw error
          }
        }
      }
    },
    async close() {
      clearInterval(signs)
      await ask("/close", { method: "POST" })
    }
  }
}

/** The farm answered, and asking again wouldn't change anything. */
class FarmProblem extends Error {}

async function saveFile(objects: FarmObjects, name: string, bytes: Uint8Array): Promise<void> {
  if (!(await objects.has(fileKey(name)))) {
    await objects.write(fileKey(name), bytes, { contentType: BINARY, isImmutable: true })
  }
}

async function readAnswer(response: Response): Promise<string> {
  const text = await response.text()

  if (!response.ok) {
    throw new FarmProblem(text || `The farm answered with ${response.status}.`)
  }

  return text
}

async function* readLines(response: Response): AsyncGenerator<AnswerLine> {
  if (!response.ok || !response.body) {
    await readAnswer(response)

    return
  }

  let rest = ""

  for await (const text of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + text).split("\n")
    rest = lines.pop() ?? ""

    for (const line of lines) {
      if (line !== "") {
        yield JSON.parse(line)
      }
    }
  }
}

/** Asks again when there was no answer at all, or when the farm says that it was busy. */
function retrying(send: Send): Send {
  return async (path, request) => {
    for (let attempt = 1; ; attempt += 1) {
      const isLast = attempt === ATTEMPTS

      try {
        const response = await send(path, request)

        if (isLast || response.status <= 500) {
          return response
        }
      } catch (error) {
        if (isLast) {
          throw new Error("The farm can't be reached.", { cause: error })
        }
      }

      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * 2 ** attempt))
    }
  }
}
