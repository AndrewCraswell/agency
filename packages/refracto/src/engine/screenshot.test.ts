import { expect, it } from "vite-plus/test"
import { retryRefusals } from "./screenshot.ts"

/** Stands in for a browser that refuses pictures, which a real one does only under heavy load. */
function createCapture(errors: string[]): () => Promise<string> {
  return () => {
    const message = errors.shift()

    return message ? Promise.reject(new Error(message)) : Promise.resolve("picture")
  }
}

const refusal = "cdpSession.send: Protocol error (Page.captureScreenshot): Unable to capture screenshot"

it("tries again when Chromium refuses", async () => {
  expect(await retryRefusals(createCapture([refusal, refusal]))).toBe("picture")
})

it("gives up after three refusals, and at once for any other problem", async () => {
  await expect(retryRefusals(createCapture([refusal, refusal, refusal]))).rejects.toThrow(refusal)
  await expect(retryRefusals(createCapture(["Target crashed"]))).rejects.toThrow("Target crashed")
})
