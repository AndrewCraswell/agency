import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { retryRefusals } from "./screenshot.ts"

/** Stands in for a browser that refuses pictures, which a real one does only under heavy load. */
function createCapture(errors: string[]): () => Promise<string> {
  return () => {
    const message = errors.shift()

    return message ? Promise.reject(new Error(message)) : Promise.resolve("picture")
  }
}

const refusal = "cdpSession.send: Protocol error (Page.captureScreenshot): Unable to capture screenshot"

beforeEach(() => void vi.useFakeTimers())

afterEach(() => void vi.useRealTimers())

it("gives Chromium more and more time after it refuses", async () => {
  const askedAt: number[] = []
  const capture = createCapture([refusal, refusal, refusal])
  const start = Date.now()

  const picture = retryRefusals(() => {
    askedAt.push(Date.now() - start)

    return capture()
  })

  await vi.runAllTimersAsync()

  expect(await picture).toBe("picture")
  expect(askedAt).toEqual([0, 50, 150, 350])
})

it("gives up after three seconds of refusals", async () => {
  const start = Date.now()

  const [answer] = await Promise.allSettled([
    retryRefusals(createCapture(Array<string>(100).fill(refusal))),
    vi.runAllTimersAsync()
  ])

  expect(answer).toMatchObject({ status: "rejected", reason: { message: refusal } })
  expect(Date.now() - start).toBe(3150)
})

it("doesn't wait without a refusal, or for any other problem", async () => {
  const start = Date.now()

  expect(await retryRefusals(createCapture([]))).toBe("picture")
  await expect(retryRefusals(createCapture(["Target crashed"]))).rejects.toThrow("Target crashed")
  expect(Date.now()).toBe(start)
})
