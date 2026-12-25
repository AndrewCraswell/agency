import { testCaptureRunner } from "@better-apps/refracto/contract-tests/captureRunnerContract"
import { chromium, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { checkDrawing } from "./checkDrawing.ts"
import { containerRunner } from "./containerRunner.ts"

testCaptureRunner("containerRunner", containerRunner({ workersPerBrowser: 2 }))

describe("checkDrawing", () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  })
  afterAll(() => browser.close())

  it("stops a run whose pictures wouldn't match the team's", async () => {
    await expect(checkDrawing(browser, "another hash")).rejects.toThrow(
      "This computer draws Refracto's test page differently"
    )
    expect(browser.contexts()).toHaveLength(0)
  })
})
