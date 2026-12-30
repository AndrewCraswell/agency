import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { timed, withTimings } from "./timings.ts"

beforeEach(() => vi.useFakeTimers({ toFake: ["performance", "setTimeout"] }))

afterEach(() => void vi.useRealTimers())

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function read(answer: () => Promise<Response>) {
  const response = withTimings(answer)
  await vi.runAllTimersAsync()

  return (await response).headers.get("server-timing")
}

it("says when each step started and how long it took, also for steps at the same time", async () => {
  const header = await read(async () => {
    await timed("session", () => wait(20))
    await Promise.all([timed("rows", () => wait(30)), timed("access", () => wait(50))])
    await timed("rows", () => wait(10))

    return new Response("the list")
  })

  expect(header).toBe(
    [
      'session;dur=20;desc="session from 0 ms"',
      'rows;dur=60;desc="rows from 20 ms, 2 times"',
      'access;dur=50;desc="access from 20 ms"',
      "total;dur=80"
    ].join(", ")
  )
})

it("keeps the steps of two requests apart, and those that fail", async () => {
  const failing = async () => {
    await wait(5)
    throw new Error("The storage is away.")
  }

  const [first, second] = await Promise.all([
    read(async () => {
      await timed("files", failing).catch(() => undefined)

      return new Response()
    }),
    read(async () => {
      await timed("project", () => wait(9))

      return new Response()
    })
  ])

  expect(first).toBe('files;dur=5;desc="files from 0 ms", total;dur=5')
  expect(second).toBe('project;dur=9;desc="project from 0 ms", total;dur=9')
})

it("says nothing with a refusal, or without any step", async () => {
  const refuse = async () => {
    await timed("access", () => wait(5))

    return new Response("There is no such project.", { status: 404 })
  }

  expect(await read(refuse)).toBeNull()
  expect(await read(async () => new Response("a page"))).toBeNull()
})
