import { chromium } from "playwright"
import { describe, expect, it, onTestFinished } from "vitest"
import { createProject } from "../fixtures/fakeProject.ts"
import { createFakeStorybook } from "../fixtures/fakeStorybook.ts"
import { summarizeRun } from "./gate.ts"
import { serveSite } from "./siteServer.ts"
import { openStoryPage } from "./storyPage.ts"

describe("repeatable pages", () => {
  /** Runs a check inside a story. The story fails, with the values, when they differ. */
  const expectInPage = (script: string, expected: unknown) => `
    const actual = await (async () => {${script}})()
    if (JSON.stringify(actual) !== ${JSON.stringify(JSON.stringify(expected))}) {
      emit("storyThrewException", new Error(JSON.stringify(actual)))
    }`

  it("fixes the date and randomness, keeps timers working, and clears storage between stories", async () => {
    const project = await createProject()
    const useStorage = expectInPage(
      `
        const databases = (await indexedDB.databases()).length
        const before = [localStorage.length, sessionStorage.length, document.cookie, databases]
        localStorage.setItem("a", "1"); sessionStorage.setItem("a", "1"); document.cookie = "a=1"
        await new Promise((resolve) => { const open = indexedDB.open("a"); open.onsuccess = () => { open.result.close(); resolve() } })
        return before`,
      [0, 0, "", 0]
    )
    const run = await project.run({
      "storage-a": useStorage,
      "storage-b": useStorage,
      "storage-c": useStorage,
      dates: expectInPage(
        `
          const first = new Date()
          await pause(30)
          return [first.toISOString(), new Date().toISOString(), new Date(0).getTime(), first instanceof Date, Date().slice(0, 15)]`,
        ["2026-01-01T12:00:00.000Z", "2026-01-01T12:00:00.000Z", 0, true, "Thu Jan 01 2026"]
      ),
      // Popular debounce helpers call Date.now() to see how much time has passed.
      debounce: expectInPage(
        `
          const start = Date.now()
          while (Date.now() - start < 20) await pause(5)
          return "called"`,
        "called"
      ),
      randomness: expectInPage(`return [Math.random() < 0.0001, Math.random() !== Math.random()]`, [true, true]),
      preferences: expectInPage(
        `return [matchMedia("(prefers-reduced-motion: reduce)").matches, navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone]`,
        [true, "en-US", "UTC"]
      )
    })

    expect(
      run.results.flatMap(({ key, outcome }) => (outcome.status === "failed" ? [[key, outcome.message]] : []))
    ).toEqual([])
  })

  it("waits for animations, late images, and images below the fold", async () => {
    const project = await createProject()
    const stories = {
      animation: `
        root.innerHTML = "<style>@keyframes appear { from { opacity: 0 } }</style><h1 style='animation: appear 5s'>Here</h1>"`,
      images: `
        const svg = "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect width='50' height='50' fill='red'/></svg>")
        root.innerHTML = "<div style='height: 3000px'></div><img alt='' loading='lazy' src=\\"" + svg + "\\">"`
    }
    await project.acceptEverything(await project.run(stories))

    expect(summarizeRun(await project.run(stories))).toMatchObject({ passed: true, unchanged: 2, unstable: 0 })
  })
})

it("remembers which other hosts didn't answer", async () => {
  const project = await createProject()
  // Chromium never connects to port 9, so this fails right away on any network.
  const { externalHosts, unreachableHosts } = await project.run({
    image: `root.innerHTML = "<h1>Logo</h1><img alt='' src='http://localhost:9/logo.png'>"`
  })

  expect({ externalHosts, unreachableHosts }).toEqual({
    externalHosts: ["localhost:9"],
    unreachableHosts: ["localhost:9"]
  })
})

/** Opens a page that can capture these stories one by one. */
async function openPage(stories: Record<string, string>, timeoutMs: number) {
  const site = await serveSite(await createFakeStorybook(stories))
  const browser = await chromium.launch()
  onTestFinished(async () => {
    await browser.close()
    await site.close()
  }, 60_000)
  const { page, capture } = await openStoryPage({
    browser,
    siteUrl: site.url,
    timeoutMs,
    onExternalHost: () => undefined,
    onUnreachableHost: () => undefined
  })

  return {
    page,
    capture: (id: string, options?: { settle: boolean }) =>
      capture(
        { storyId: id, title: "Fake", name: id, mode: "default", key: `${id}/default`, file: null, hasTest: false },
        { viewport: { width: 400, height: 300 } },
        options
      )
  }
}

it("says that a story left its page, even when it left before Refracto started to wait", async () => {
  const { page, capture } = await openPage({ leaves: `location.href = "about:blank"; await pause(60_000)` }, 1500)
  const evaluate = page.evaluate.bind(page)
  page.evaluate = async (...args: Parameters<typeof evaluate>) => {
    await page.waitForURL("about:blank")

    return evaluate(...args)
  }

  await expect(capture("leaves")).rejects.toThrow("The story left or reloaded its page.")
})

it("waits for a story to settle, but not forever", async () => {
  const { capture } = await openPage(
    {
      found: `root.innerHTML = "<h1>Found</h1>"`,
      searches: `
        root.innerHTML = "<h1>Searching</h1>"
        setTimeout(async () => {
          await fetch("index.json")
          setTimeout(() => (root.innerHTML = "<h1>Found</h1>"), 300)
        }, 300)`,
      counts: `setInterval(() => (root.innerHTML = "<h1>" + performance.now() + "</h1>"), 50)`
    },
    10_000
  )
  const found = await capture("found")

  expect(await capture("searches", { settle: true })).toEqual(found)
  expect(await capture("counts", { settle: true })).toMatchObject({ status: "captured" })
})
