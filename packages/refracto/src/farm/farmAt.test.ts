import { afterEach, expect, it, vi } from "vite-plus/test"
import { createCoordinator } from "./coordinator.ts"
import { farmAt } from "./farmAt.ts"

const FARM = "https://farm.example.com"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** A run of one machine on a farm whose answers `disturb` can change on their way. */
async function openRun({ disturb = (response: Response) => response } = {}) {
  const plan = { targetMs: 30_000, machines: 1, isPartial: false }
  const coordinator = createCoordinator({ plan, onNeeded: () => undefined })

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init)

    if (request.url === `${FARM}/runs`) {
      return Response.json({ id: "1", machines: 1 })
    }

    if (request.url.includes("/objects/")) {
      return new Response(null, { status: request.method === "HEAD" ? 404 : 201 })
    }

    const response = await coordinator.answerClient(request)

    return request.url.includes("/answers") ? disturb(response) : response
  })

  let requests = 0

  const session = await farmAt({ address: FARM, key: "a key" }).open({
    ...plan,
    project: "shop",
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

  return { session, work }
}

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

  const answers = readAll(session.share([{ name: "a", text: "task a" }]))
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
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_URL", "https://github.example.com/token")
  vi.stubEnv("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "secret")

  const asked: string[] = []

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    asked.push(new Request(input).url)

    return Response.json({ value: "a token" })
  })

  await farmAt({ address: `${FARM}/` }).images.read("0".repeat(64))

  expect(asked[0]).toBe(`https://github.example.com/token?audience=${encodeURIComponent(FARM)}`)
})
