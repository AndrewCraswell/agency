import { testCaptureRunner } from "@better-apps/refracto/contract-tests/captureRunnerContract"
import { browserModes } from "@better-apps/refracto/contracts/browserModes"
import { createProject } from "@better-apps/refracto/fixtures/fakeProject"
import { chromium, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test"
import { checkDrawing } from "./checkDrawing.ts"
import { containerRunner } from "./containerRunner.ts"

testCaptureRunner("containerRunner", containerRunner({ workersPerBrowser: 2 }))

it("captures all four browsers in one run and keeps approvals when the browser list changes", async () => {
  const project = await createProject()
  const runner = containerRunner()
  const desktop = { viewport: { width: 360, height: 240 } }
  const modes = browserModes({ desktop }, ["chrome", "firefox", "safari", "edge"])

  const stories = {
    button: `
      if (localStorage.length || document.cookie) throw new Error("Previous story left data")
      localStorage.setItem("test", "1")
      document.cookie = "test=1"
      const ua = navigator.userAgent
      const size = ua.includes("Firefox/") ? 20 : ua.includes("Edg/") ? 30 : ua.includes("Chrome/") ? 40 : 50
      root.innerHTML = '<div style="width:' + size + 'px;height:12px;background:red"></div>'
    `
  }

  const first = await project.run({ ...stories, second: stories.button }, { runner, modes, workers: 1 })
  expect(
    first.results
      .slice(0, 4)
      .map(({ mode, outcome }) => [mode, outcome.status === "captured" ? outcome.content?.[2] : outcome])
  ).toEqual([
    ["desktop@chrome", 40],
    ["desktop@edge", 30],
    ["desktop@firefox", 20],
    ["desktop@safari", 50]
  ])
  expect(first.results.slice(4).map(({ outcome }) => outcome.status)).toEqual(Array(4).fill("captured"))
  await project.acceptEverything(first)

  const next = await project.run(
    { ...stories, second: stories.button },
    { runner, modes: browserModes({ desktop }, ["chrome", "firefox"]) }
  )

  expect(next.environment.browsers).toEqual(first.environment.browsers?.slice(0, 2))

  expect(next.results.map(({ outcome }) => outcome.status === "captured" && outcome.visual.status)).toEqual([
    "unchanged",
    "unchanged",
    "unchanged",
    "unchanged"
  ])
}, 120_000)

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
