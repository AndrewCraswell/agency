import { rendererManifest } from "../adapters/manifests.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { ProjectPlace } from "../adapters/projectObjects.ts"
import { MAX_LOOKUP } from "../adapters/reviewPublisher.ts"
import { compressText, decompressText } from "../compressedText.ts"
import type { CaptureFarm, FarmSession, FarmTask } from "../contracts/captureFarm.ts"
import { hashBytes } from "../hash.ts"
import { NEWS_LIMIT_MS, SIGN_OF_LIFE_MS, type AnswerLine, type Arrival, type TaskBatch } from "./coordinator.ts"
import { httpObjects, type FarmObjects, type Send } from "./httpObjects.ts"
import { ownConnection } from "./ownConnection.ts"
import { projectPath } from "./projectPath.ts"
import { proveRun } from "./proveRun.ts"

const BINARY = "application/octet-stream"

/** How often to try again when the connection to the farm breaks. */
const ATTEMPTS = 4
const PAUSE_MS = 250

/** When the farm is silent for longer than it ever should be, the answer is stuck on its way. */
const SILENT_MS = NEWS_LIMIT_MS + 2000

/** Which farm, and for which project. The farm keeps the files of each project apart. */
export interface FarmOptions extends ProjectPlace {
  /** Where the farm is, such as `https://farm.example.com`. */
  address: string
  /** The farm's key. A workflow on GitHub doesn't need one, because GitHub itself says which repository it belongs to. */
  key?: string
  /** Publish references only when the farm and dashboard use the same project bucket. */
  sharedImages?: boolean
}

/** Where a farm keeps the files that a run brings along. Each has its own content as its name. */
export const fileKey = (hash: string) => `files/${hash}`

/** Uses the farm at this address. It works the same for every cloud, because each one's farm answers the same questions. */
export function farmAt({ address: writtenAddress, key, sharedImages = false, ...place }: FarmOptions): CaptureFarm {
  // The farm compares this with its own address, which has no slash at the end.
  const address = new URL(writtenAddress).origin
  const projectAddress = address + projectPath(place)
  const prove = key ? async () => key : proveRun(address)
  const authorize = async () => `Bearer ${await prove()}`

  const send: Send = async (path, request = {}) => {
    const headers = new Headers(request.headers)
    headers.set("authorization", await authorize())

    return fetch(projectAddress + path, { ...request, headers })
  }

  const askAlone = ownConnection(address)

  const askFarm = retrying(send)
  const objects = httpObjects(address, askFarm)

  async function inventory(hashes?: readonly string[]) {
    // A caller without a candidate set needs direct availability checks for arbitrary hashes.
    if (!hashes) {
      return null
    }

    const known = new Set<string>()

    for (let i = 0; i < hashes.length; i += MAX_LOOKUP) {
      const batch = hashes.slice(i, i + MAX_LOOKUP)
      const response = await askFarm("/image-inventory", { method: "POST", body: JSON.stringify(batch) })

      if (response.status === 204) {
        return null
      }

      if (!response.ok) {
        throw new Error("Unable to check saved images.")
      }

      const found = await response.bytes()

      if (found.length !== Math.ceil(batch.length / 8)) {
        throw new Error("The image inventory is incomplete.")
      }

      batch.forEach((hash, n) => {
        if (Math.floor(found[Math.floor(n / 8)]! / 2 ** (n % 8)) % 2 === 1) {
          known.add(hash)
        }
      })
    }

    return (hash: string) => known.has(hash)
  }

  return {
    name: address,
    async renderer() {
      const response = await askFarm("/renderer")

      if (response.status === 204) {
        return null
      }

      return rendererManifest.parse(JSON.parse(await readAnswer(response)))
    },
    images: { ...imagesIn(objects), ...(sharedImages && { sharedWithPublisher: true, inventory }) },
    async open({ program, ...request }) {
      const name = hashBytes(program)

      // The coordinator waits for preparation before starting machines, so both requests can run together.
      const [opening, upload] = await Promise.allSettled([
        send("/runs", { method: "POST", body: JSON.stringify({ ...request, program: name }) }),
        saveFile(objects, program)
      ])

      if (opening.status === "rejected") {
        throw opening.reason
      }

      const { id, machines }: { id: string; machines: number } = JSON.parse(await readAnswer(opening.value))
      const ask: Send = (path, request) => send(`/runs/${id}${path}`, request)

      if (upload.status === "rejected") {
        await ask("/close", { method: "POST" }).catch(() => undefined)
        throw upload.reason
      }

      const askForNews = retrying(async (path, _request, attempt) =>
        askAlone(new URL(`${projectAddress}/runs/${id}${path}`), {
          headers: new Headers({ authorization: await authorize() }),
          // Each time, it waits longer, in case that the connection is only slow.
          silentMs: SILENT_MS * 2 ** (attempt - 1)
        })
      )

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

export function openSession({ ask, askForNews, objects, machines }: SessionParts): FarmSession {
  const askSafely = retrying(ask)
  let laterFiles: Uint8Array | null = null
  // A large upload can keep the farm waiting for the next request.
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
    async prepare({ files, later, settings, spentMs }) {
      const began = Date.now()
      const name = await saveFile(objects, files)
      const spent = spentMs + Date.now() - began
      const arrival: Arrival = { files: name, later: hashBytes(later), settings, spentMs: spent }
      const body = JSON.stringify(arrival)
      await readAnswer(await askSafely("/preparation", { method: "PUT", body }))
      laterFiles = later
    },
    async share(tasks, more) {
      async function send(batch: TaskBatch) {
        const body = await compressText(JSON.stringify(batch))
        await readAnswer(await askSafely("/tasks", { method: "PUT", body }))
      }

      let from = 0

      async function sendTasks(items: Iterable<FarmTask>, isLast: boolean) {
        let batch: FarmTask[] = []
        let characters = 0

        for (const task of items) {
          if (batch.length >= 1000 || characters >= 1024 * 1024) {
            await send({ from, tasks: batch, isLast: false })
            from += batch.length
            batch = []
            characters = 0
          }

          batch.push(task)
          characters += task.text.length
        }

        if (batch.length || isLast) {
          await send({ from, tasks: batch, isLast })
          from += batch.length
        }
      }

      await sendTasks(tasks, !more)

      // On a slow connection, they would have held up the tasks. Nobody waits for them at the end either: a story that needs
      // one isn't done before it's there. If they are missing then, the next run sends them.
      const problem = Promise.withResolvers<never>()
      problem.promise.catch(() => undefined)

      if (laterFiles) {
        saveFile(objects, laterFiles).catch(problem.reject)
      }

      if (more) {
        await sendTasks(await more, true)
      }

      return readAnswers(askForNews, problem.promise)
    },
    async close() {
      clearInterval(signs)
      await ask("/close", { method: "POST" })
    }
  }
}

/** Returns the answers to all tasks as they come. Stops when `problem` rejects. */
async function* readAnswers(ask: Send, problem: Promise<never>): AsyncGenerator<string> {
  let received = 0
  let coming = readLines(ask, received)

  for (;;) {
    const lines = await Promise.race([coming, problem])
    const last = lines.at(-1)
    received += lines.length

    // The next ones can already be on their way while these are used.
    if (!last || "answer" in last) {
      coming = readLines(ask, received)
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
}

/** The farm answered, and asking again wouldn't change anything. */
class FarmProblem extends Error {}

/** Saves a file unless it is there already. Returns its name. */
async function saveFile(objects: FarmObjects, bytes: Uint8Array): Promise<string> {
  const name = hashBytes(bytes)
  const key = fileKey(name)

  if (!(await objects.has(key))) {
    await objects.write(key, bytes, { contentType: BINARY, isImmutable: true })
  }

  return name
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

/** Asks again when there was no complete answer, or when the farm says that it was busy. */
function retrying(send: (path: string, request: RequestInit | undefined, attempt: number) => Promise<Response>): Send {
  return async (path, request) => {
    for (let attempt = 1; ; attempt += 1) {
      const isLast = attempt === ATTEMPTS

      try {
        const response = await send(path, request, attempt)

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
