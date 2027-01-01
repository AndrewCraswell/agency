import type { ChildProcess } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { localObjects } from "../adapters/localObjects.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { FarmRequest } from "../contracts/captureFarm.ts"
import { hashBytes } from "../hash.ts"
import { answerObject } from "./answerObject.ts"
import { createCoordinator } from "./coordinator.ts"
import { fileKey, openSession } from "./farmAt.ts"
import type { FarmObjects, Send } from "./httpObjects.ts"
import { serveMachine } from "./serveMachine.ts"

type Launch = (address: string, program: string) => { child: ChildProcess; stop: () => Promise<void> }

/** GitHub schedules the parts. Inside each part the normal farm protocol drives one local machine. */
export async function coordinateMachine({ program, ...plan }: FarmRequest, blobs: BlobStore, launch: Launch) {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-machine-"))
  const files = localObjects(directory)
  const hash = hashBytes(program)
  let closed = false
  const stops: Array<() => Promise<void>> = []

  const coordinator = createCoordinator({
    plan: { ...plan, machines: 1 },
    onNeeded(numbers) {
      for (const number of numbers) {
        const id = String(number)
        void start(id).catch((error: Error) => coordinator.lose(id, String(error)))
      }
    }
  })

  async function start(id: string) {
    const server = await serveMachine(async (request) => {
      const { pathname } = new URL(request.url)

      if (pathname.startsWith("/run/")) {
        return coordinator.answerMachine(id, request)
      }

      return answerFile(files, blobs, request, pathname)
    })

    if (closed) {
      server.close()

      return
    }

    stops.push(async () => server.close())
    const { child, stop } = launch(server.address, hash)
    stops.push(stop)
    child.once("error", (error) => coordinator.lose(id, error.message))
    child.once("exit", (code) => {
      if (!closed) {
        coordinator.lose(id, `The capture container stopped with code ${code}.`)
      }
    })
  }

  async function close() {
    closed = true
    await Promise.allSettled(stops.map((stop) => stop()))
    await rm(directory, { recursive: true, force: true })
  }

  const ask: Send = async (route, init) => {
    if (route === "/close") {
      await close()

      return new Response(null, { status: 204 })
    }

    return coordinator.answerClient(new Request("http://localhost" + route, init))
  }

  try {
    await files.write(fileKey(hash), program, { contentType: "application/octet-stream" })

    return openSession({ ask, askForNews: ask, machines: 1, objects: files })
  } catch (error) {
    await close()
    throw error
  }
}

async function answerFile(files: FarmObjects, blobs: BlobStore, request: Request, pathname: string) {
  const match = /^\/objects\/(images|previews)\/([a-f0-9]{64})\.(?:png|webp)$/.exec(pathname)

  if (match) {
    const store = match[1] === "images" ? blobs : blobs.previews

    if (!store) {
      return new Response(null, { status: 404 })
    }

    const key = match[2]!

    const mapped: FarmObjects = {
      name: "capture part",
      has: async () => (store === blobs && blobs.has ? blobs.has(key) : Boolean(await store.read(key))),
      async read(_key, length) {
        const bytes = await store.read(key, length)

        return bytes ? { bytes, version: key } : null
      },
      async write(_key, bytes) {
        if (store === blobs && hashBytes(bytes) !== key) {
          return false
        }

        await store.write(key, bytes)

        return true
      }
    }

    return (await answerObject(mapped, request))!
  }

  if (!/^\/objects\/(?:files\/[a-f0-9]{64}|checks\/[\w-]+\/[\w-]+\.json)$/.test(pathname)) {
    return new Response(null, { status: 403 })
  }

  return (await answerObject(files, request))!
}
