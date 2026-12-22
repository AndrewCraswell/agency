import type { Page } from "playwright"
import { expect, it } from "vitest"
import { takeScreenshot } from "./screenshot.ts"

/** Stands in for a page whose browser refuses screenshots, which a real browser does only under heavy load. */
function createPage(errors: string[]): Page {
  const screenshot = () => {
    const message = errors.shift()

    return message ? Promise.reject(new Error(message)) : Promise.resolve(new Uint8Array([1]))
  }

  return { screenshot } as unknown as Page
}

const refusal = "page.screenshot: Protocol error (Page.captureScreenshot): Unable to capture screenshot"

it("tries again when Chromium refuses", async () => {
  expect(await takeScreenshot(createPage([refusal, refusal]), 1000)).toEqual(new Uint8Array([1]))
})

it("gives up after three refusals, and at once for any other problem", async () => {
  await expect(takeScreenshot(createPage([refusal, refusal, refusal]), 1000)).rejects.toThrow(refusal)
  await expect(takeScreenshot(createPage(["Target crashed"]), 1000)).rejects.toThrow("Target crashed")
})
