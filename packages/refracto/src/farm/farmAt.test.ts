import { afterEach, expect, it, vi } from "vite-plus/test"
import { hashBytes } from "../hash.ts"
import { createCoordinator } from "./coordinator.ts"
import { farmAt } from "./farmAt.ts"
import type { Ask } from "./ownConnection.ts"

const FARM = "https://farm.example.com"

// The answers come over a connection of their own, which has its own tests.
const own = vi.hoisted(() => {
  const ask: Ask = async () => new Response()

  return { ask }
})

vi.mock("./ownConnection.ts", () => ({ ownConnection: (): Ask => (url, question) => own.ask(url, question) }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it("uses the authenticated project inventory only for shared storage and refreshes it for each run", async () => {
  const options = { organization: "contoso", project: "shop", key: "secret", address: FARM }
  const hash = hashBytes("picture")

  const request = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(async (input, init) => {
      const url = new Request(input, init)
      expect(url.url).toBe(FARM + "/contoso/shop/image-inventory")
      expect(url.headers.get("authorization")).toBe("Bearer secret")

      expect(await url.json()).toEqual([hash])

      return new Response(new Uint8Array([1]))
    })
    .mockResolvedValueOnce(new Response(new Uint8Array([0])))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))

  const shared = farmAt({ ...options, sharedImages: true }).images
  expect(farmAt(options).images.inventory).toBeUndefined()
  expect(await shared.inventory?.()).toBeNull()
  const first = await shared.inventory?.([hash])
  expect(first?.(hash)).toBe(true)
  expect(first?.(hashBytes("other"))).toBe(false)
  expect((await shared.inventory?.([hash]))?.(hash)).toBe(false)
  expect(await shared.inventory?.([hash])).toBeNull()
  expect(request).toHaveBeenCalledTimes(3)
})

/** A run of one machine on a farm whose answers `disturb` can change on their way. `store` answers when a file is sent. */
async function openRun({
  disturb = (response) => response,
  store = () => new Response(null, { status: 201 })
}: {
  disturb?(this: void, response: Response, silentMs: number): Response
  store?(this: void, request: Request): Response
} = {}) {
  const plan = { targetMs: 30_000, machines: 1, isPartial: false }
  const coordinator = createCoordinator({ plan, onNeeded: () => undefined })

  own.ask = async (url, { headers, silentMs }) =>
    disturb(await coordinator.answerClient(new Request(url, { headers })), silentMs)

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init)

    if (request.url === `${FARM}/contoso/shop/runs`) {
      return Response.json({ id: "1", machines: 1 })
    }

    if (request.url.includes("/objects/")) {
      return request.method === "HEAD" ? new Response(null, { status: 404 }) : store(request)
    }

    return coordinator.answerClient(request)
  })

  let requests = 0

  const session = await farmAt({ address: FARM, key: "a key", organization: "contoso", project: "shop" }).open({
    ...plan,
    program: new TextEncoder().encode("the program")
  })

  async function work(answers: [number, string][] = []) {
    const body = JSON.stringify({
      answers: answers.map(([id, text]) => [id, text, { ms: 100 }]),
      number: (requests += 1),
      isAhead: false,
      pages: 1
    })

    const response = await coordinator.answerMachine("0", new Request(`${FARM}/work`, { method: "POST", body }))

    return response.json()
  }

  await coordinator.answerClient(
    new Request(FARM + "/preparation", {
      method: "PUT",
      body: JSON.stringify({ files: "site", later: "maps", settings: "{}" })
    })
  )

  return { session, work }
}

it("closes the session after a failed program upload", async () => {
  await expect(openRun({ store: () => new Response("Upload denied", { status: 403 }) })).rejects.toThrow(
    "answered with 403"
  )
  expect(fetch).toHaveBeenCalledWith(`${FARM}/contoso/shop/runs/1/close`, expect.objectContaining({ method: "POST" }))
})

it("returns every answer once, even if the connection breaks", async () => {
  let isBroken = false

  const { session, work } = await openRun({
    disturb(response) {
      if (isBroken) {
        return response
      }

      isBroken = true

      return new Response(
        new ReadableStream({
          start: (controller) => controller.error(new Error("The connection broke."))
        })
      )
    }
  })

  const answers = readAll(await session.share([{ name: "a", text: "task a" }], null))
  await expect.poll(async () => (await work()).tasks).toEqual([{ id: 0, text: "task a" }])
  await work([[0, "answer a"]])

  expect(await answers).toEqual(["answer a"])
})

it("asks again when an answer gets stuck, and waits longer each time", async () => {
  const limits: number[] = []

  const { session, work } = await openRun({
    disturb(response, silentMs) {
      limits.push(silentMs)

      if (limits.length < 3) {
        throw new Error(`Nothing came for ${silentMs} ms.`)
      }

      return response
    }
  })

  const answers = readAll(await session.share([{ name: "a", text: "task a" }], null))
  await expect.poll(async () => (await work()).tasks).toEqual([{ id: 0, text: "task a" }])
  await work([[0, "answer a"]])

  expect(await answers).toEqual(["answer a"])
  expect(limits.slice(0, 3)).toEqual([4000, 8000, 16_000])
})

it("sends files that hardly any machine needs after the tasks, and ends the run when that fails", async () => {
  const saved: string[] = []

  const { session } = await openRun({
    store(request) {
      saved.push(new URL(request.url).pathname)

      return new Response(null, { status: saved.length < 3 ? 204 : 403 })
    }
  })

  const [files, later] = ["what every page needs", "a source map"].map((text) => new TextEncoder().encode(text))
  await session.prepare({ files: files!, later: later!, settings: "{}", spentMs: 0 })

  // The first one is the program. More would be in the way of the tasks.
  expect(saved.slice(1)).toEqual([`/contoso/shop/objects/files/${hashBytes(files!)}`])

  const answers = readAll(await session.share([{ name: "a", text: "task a" }], null))

  await expect(answers).rejects.toThrow("The farm couldn't use one of its files. It answered with 403.")
  expect(saved.slice(2)).toEqual([`/contoso/shop/objects/files/${hashBytes(later!)}`])
})

it("shares the first tasks while the others aren't known yet", async () => {
  const { session, work } = await openRun()
  const more = Promise.withResolvers<{ name: string; text: string }[]>()
  const sharing = session.share([{ name: "a", text: "task a" }], more.promise)
  await expect.poll(async () => (await work()).tasks).toEqual([{ id: 0, text: "task a" }])
  const next = work([[0, "answer a"]])
  more.resolve([{ name: "b", text: "task b" }])
  const answers = readAll(await sharing)
  expect((await next).tasks).toEqual([{ id: 1, text: "task b" }])
  await work([[1, "answer b"]])

  expect(await answers).toEqual(["answer a", "answer b"])
})

it("waits for the others when it has no first tasks", async () => {
  const { session, work } = await openRun()
  const answers = session.share([], Promise.resolve([{ name: "a", text: "task a" }])).then(readAll)
  await expect.poll(async () => (await work()).tasks).toEqual([{ id: 0, text: "task a" }])
  await work([[0, "answer a"]])

  expect(await answers).toEqual(["answer a"])
})

async function readAll(answers: AsyncIterable<string>): Promise<string[]> {
  const all: string[] = []

  for await (const answer of answers) {
    all.push(answer)
  }

  return all
}

it("asks GitHub for a token for the farm's address, however it was written", async () => {
  vi.stubEnv("GITHUB_ACTIONS", "true")
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_URL", "https://github.example.com/token")
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "secret")

  const asked: string[] = []

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    asked.push(new Request(input).url)

    return Response.json({ value: "a token" })
  })

  await farmAt({ address: `${FARM}/`, organization: "contoso", project: "shop" }).images.read("0".repeat(64))

  expect(asked).toEqual([
    `https://github.example.com/token?audience=${encodeURIComponent(FARM)}`,
    `${FARM}/contoso/shop/objects/images/${"0".repeat(64)}.png`
  ])
})

it("sends a large task list in order, then continues numbering after the deferred tasks arrive", async () => {
  const { session, work } = await openRun()
  const first = "a".repeat(1024 * 1024)

  const answers = readAll(
    await session.share(
      [
        { name: "first", text: first },
        { name: "second", text: "b" }
      ],
      Promise.resolve([{ name: "third", text: "c" }])
    )
  )

  expect(
    vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => (url instanceof Request ? url.url : url.toString()).endsWith("/tasks"))
  ).toHaveLength(3)
  let assigned = await work()
  const seen: string[] = []

  while (seen.filter(Boolean).length < 3) {
    const tasks: { id: number; text: string }[] = assigned.tasks
    expect(tasks.length).toBeGreaterThan(0)

    for (const task of tasks) {
      seen[task.id] = task.text
    }

    assigned = await work(tasks.map(({ id }) => [id, String(id)]))
  }

  expect(seen).toEqual([first, "b", "c"])
  expect((await answers).sort()).toEqual(["0", "1", "2"])
})
