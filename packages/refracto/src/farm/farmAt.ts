import { imagesIn } from "../adapters/objectStorage.ts"
import type { CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import { hashBytes } from "../hash.ts"
import { compressText, decompressText } from "./compressedText.ts"
import { NEWS_LIMIT_MS, SIGN_OF_LIFE_MS, type AnswerLine, type Preparation } from "./coordinator.ts"
import { githubIdentity } from "./githubIdentity.ts"
import { httpObjects, type FarmObjects, type Send } from "./httpObjects.ts"
import { ownConnection } from "./ownConnection.ts"

const BINARY = "application/octet-stream"

/** How often to try again when the connection to the farm breaks. */
const ATTEMPTS = 4
const PAUSE_MS = 250

/** When the farm is silent for longer than it ever should be, the answer is stuck on its way. */
const SILENT_MS = NEWS_LIMIT_MS + 2000

export interface FarmOptions {
  /** Where the farm is, such as `https://farm.example.com`. */
  address: string
  /** The farm's key. A workflow on GitHub doesn't need one, because GitHub itself says which repository it belongs to. */
  key?: string
}

/** Where a farm keeps the files that a run brings along. Each has its own content as its name. */
export const fileKey = (hash: string) => `files/${hash}`

/** Uses the farm at this address. It works the same for every cloud, because each one's farm answers the same questions. */
export function farmAt({ address: writtenAddress, key }: FarmOptions): CaptureFarm {
  // The farm compares this with its own address, which has no slash at the end.
  const address = new URL(writtenAddress).origin
  const authorize = key ? async () => `Bearer ${key}` : githubIdentity(address)

  const send: Send = async (path, request = {}) => {
    const headers = new Headers(request.headers)
    headers.set("authorization", await authorize())

    return fetch(new URL(path, address), { ...request, headers })
  }

  const askAlone = ownConnection(address)

  const sendAlone: Send = async (path, request = {}) => {
    const headers = new Headers({ authorization: await authorize() })

    return askAlone(new URL(path, address), { headers, signal: request.signal })
  }

  const objects = httpObjects(address, retrying(send))

  return {
    name: address,
    images: imagesIn(objects),
    async open({ program, ...request }) {
      const name = hashBytes(program)

      // The machines ask for the program once they have started, so nobody has to wait for either of these.
      const [response] = await Promise.all([
        send("/runs", { method: "POST", body: JSON.stringify({ ...request, program: name }) }),
        saveFile(objects, name, program)
      ])

      const { id, machines }: { id: string; machines: number } = JSON.parse(await readAnswer(response))
      const ask: Send = (path, request) => send(`/runs/${id}${path}`, request)
      const askForNews = retrying((path, request) => sendAlone(`/runs/${id}${path}`, request), SILENT_MS)

      return openSession({ ask, askForNews, objects, machines })
    }
  }
}

interface SessionParts {
  ask: Send
  /** Asks for answers. That is all the build machine does for most of a run, so it has to work when a connection doesn't. */
  askForNews: Send
  objects: FarmObjects
  machines: number
}

function openSession({ ask, askForNews, objects, machines }: SessionParts): FarmSession {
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
      const body = await compressText(JSON.stringify(tasks))
      await readAnswer(await askSafely("/tasks", { method: "PUT", body }))
      let received = 0
      let coming = readLines(askForNews, received)

      for (;;) {
        const lines = await coming
        const last = lines.at(-1)
        received += lines.length

        // The next ones can already be on their way while these are used.
        if (!last || "answer" in last) {
          coming = readLines(askForNews, received)
          // A failure counts once these answers have been used.
          coming.catch(() => undefined)
        }

        for (const line of lines) {
          if ("problem" in line) {
            throw new FarmProblem(line.problem)
          }

          if ("isFinished" in line) {
            return
          }

          yield line.answer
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

/** Waits for more answers. Returns none if there were none for a while. */
async function readLines(ask: Send, from: number): Promise<AnswerLine[]> {
  const response = await ask(`/answers?from=${from}`)

  if (response.status !== 200) {
    await readAnswer(response)

    return []
  }

  const text = await decompressText(await response.blob())

  return text.split("\n").map((line) => JSON.parse(line))
}

/**
 * Asks again when there was no complete answer, or when the farm says that it was busy. With `silentMs`, it also does that
 * when nothing comes for so long, which only helps if `send` then takes a new connection.
 */
function retrying(send: Send, silentMs?: number): Send {
  return async (path, request) => {
    for (let attempt = 1; ; attempt += 1) {
      const isLast = attempt === ATTEMPTS

      try {
        // Each time, it waits longer, in case that the connection is only slow.
        const response = await (silentMs
          ? sendWithin(silentMs * 2 ** (attempt - 1), send, path, request)
          : send(path, request))

        if (isLast || response.status <= 500) {
          // The connection can still break while the content is on its way.
          const content = await response.bytes()

          return new Response(content.length > 0 ? content : null, response)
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

/** Gives up when the answer doesn't begin in time. Its content may take longer. */
async function sendWithin(limitMs: number, send: Send, path: string, request?: RequestInit): Promise<Response> {
  const silence = new AbortController()
  const timer = setTimeout(() => silence.abort(), limitMs)

  try {
    return await send(path, { ...request, signal: silence.signal })
  } finally {
    clearTimeout(timer)
  }
}
