import type { Page } from "playwright"
import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { demoRunParts } from "../../../../demo/demoRunParts.ts"
import { demoSignIn } from "../../../../demo/demoSignIn.ts"
import { ReviewRefusedError } from "../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { withStartingIssues } from "../../testing/firstPictures.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const RUN = "/runs/900"
const PAGE = `${RUN}/first-pictures`
const COMPONENTS = 46

const openApp = prepareApp()

const cards = (page: Page) => page.locator("main .fui-Card")

/** Opens the page, and remembers what someone sends from it. */
async function openPictures(source: Partial<ReviewSource> = {}) {
  const demo = createDemoSource()
  const submitReview = vi.fn<ReviewSource["submitReview"]>(async () => undefined)

  const { page } = await openApp(RUN, {
    source: { ...demo, ...(source.loadRun && demoRunParts(source.loadRun)), submitReview, ...source }
  })

  return { page, submitReview }
}

async function approve(page: Page, edit: (page: Page) => Promise<void> = async () => undefined) {
  await page.getByRole("button", { name: "Approve all" }).click()
  await edit(page)
  await page.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click()
}

async function checkGrid(page: Page) {
  await page.getByRole("link", { name: "Avatar", exact: true }).waitFor()
  const count = await cards(page).count()
  expect(count).toBeGreaterThan(0)
  expect(count).toBeLessThan(COMPONENTS)
}

describe("the first pictures of a project", () => {
  it("come before any single picture, and are approved at once", async () => {
    const { page, submitReview } = await openPictures()
    await expect.poll(pathOf(page)).toBe(PAGE)
    await expect.poll(isShown(page.getByText("46 components, 318 stories"))).toBe(true)
    await checkGrid(page)

    await approve(page, async () => {
      await expect.poll(isShown(page.getByRole("dialog", { name: "Approve 316 pictures?" }))).toBe(true)
    })

    // This server has nothing left to set up.
    await expect.poll(pathOf(page)).toBe("/runs")
    await expect.poll(isShown(page.getByText("First pictures approved"))).toBe(true)
    expect(submitReview.mock.calls[0]![1]).toMatchObject({ verdicts: {}, approvesReady: { seen: "all demo" } })
    expect(submitReview.mock.calls[0]![1].acceptsFailures).toBe(true)
  })

  it("leave the broken stories open when someone wants that", async () => {
    const { page, submitReview } = await openPictures()

    await approve(page, () =>
      page.getByRole("checkbox", { name: "Don’t let the 2 that didn’t load block anyone" }).uncheck()
    )

    await expect.poll(isShown(page.getByText("What still needs a fix waits in this run."))).toBe(true)
    expect(submitReview.mock.calls[0]![1].acceptsFailures).toBeUndefined()
  })

  it("ignore the issues that are there from the start, or leave those stories out", async () => {
    const { page, submitReview } = await openPictures(withStartingIssues(createDemoSource()))
    const checkbox = page.getByRole("checkbox", { name: "Ignore accessibility issues in 10 pictures" })

    await approve(page, async () => {
      await expect.poll(isShown(page.getByRole("dialog", { name: "Approve 316 pictures?" }))).toBe(true)
      await checkbox.uncheck()
      await expect.poll(isShown(page.getByRole("dialog", { name: "Approve 306 pictures?" }))).toBe(true)
      await checkbox.check()
    })

    await expect.poll(() => submitReview.mock.calls.length).toBe(1)

    expect(submitReview.mock.calls[0]![1].approvesReady).toEqual({
      seen: "all demo",
      ignoresIssuesWith: "There since the first pictures"
    })
  })

  it("can be searched, and open at a story with a way back", async () => {
    const { page } = await openPictures()
    await page.getByRole("searchbox", { name: "Find a component" }).fill("avatar")
    await expect.poll(() => cards(page).count()).toBe(2)

    await page.getByRole("link", { name: "Avatar", exact: true }).click()
    await expect.poll(pathOf(page)).toMatch(/^\/runs\/900\/avatar--/)
    await page.getByRole("link", { name: "Back to the first pictures" }).click()
    await expect.poll(pathOf(page)).toBe(PAGE)
  })

  it("list what didn’t load, and why", async () => {
    const { page } = await openPictures()
    await page.getByRole("button", { name: "Show them" }).click()

    await expect.poll(isShown(page.getByRole("heading", { name: "Didn’t load" }))).toBe(true)
    await expect.poll(isShown(page.getByText("Error: items is not iterable"))).toBe(true)
    await page.getByRole("button", { name: "Back to all pictures" }).click()
    await checkGrid(page)

    await page.getByRole("button", { name: "Show them" }).click()
    await page.getByRole("link", { name: "Open story Menu, Async items" }).click()
    await expect.poll(pathOf(page)).toMatch(/^\/runs\/900\/menu--/)
  })

  it("stay when they weren’t saved, and can be sent again", async () => {
    let attempts = 0

    const { page } = await openPictures({
      async submitReview() {
        attempts += 1

        if (attempts === 1) {
          throw new Error("The branch changed in between.")
        }
      }
    })

    await approve(page)
    await expect.poll(isShown(page.getByText("Nothing was approved. The branch changed in between."))).toBe(true)
    await page.getByRole("button", { name: "Try again" }).click()
    await expect.poll(pathOf(page)).toBe("/runs")
  })

  it("ask for their project again when it didn’t load", async () => {
    const demo = createDemoSource()
    let isBroken = true
    let loads = 0

    const { page } = await openPictures({
      async loadProject() {
        loads += 1

        if (isBroken) {
          throw new Error("The database is busy.")
        }

        return demo.loadProject()
      }
    })

    // The page also asks by itself, so the button is tried while no answer can make it go away.
    const retry = page.getByRole("button", { name: "Try again" })
    await expect.poll(isShown(page.getByRole("heading", { name: "This project didn’t load" }))).toBe(true)
    await retry.waitFor()
    const before = loads
    await retry.click()
    await expect.poll(() => loads).toBeGreaterThan(before)

    isBroken = false
    await expect
      .poll(async () => {
        // It doesn't ask again while the click still waits for its answer.
        await page.evaluate(() => window.dispatchEvent(new Event("focus")))

        return cards(page).count()
      })
      .toBeGreaterThan(0)
    await checkGrid(page)
  })

  it("open their Storybook once it is uploaded, also when one of the questions in between fails", async () => {
    const demo = createDemoSource()
    let loads = 0

    const { page } = await openPictures({
      async loadRunOverview(id) {
        const run = await demo.loadRunOverview(id)
        loads += 1

        if (loads === 2) {
          throw new Error("The database is busy.")
        }

        return run && loads < 4 ? { ...run, storybook: { state: "uploading" } } : run
      }
    })

    await expect.poll(() => loads, { timeout: 20_000 }).toBeGreaterThanOrEqual(4)
    expect(pathOf(page)()).toBe(PAGE)
    await page.getByRole("button", { name: "More for these pictures" }).click()
    await expect.poll(() => page.getByRole("menuitem", { name: "Open Storybook" }).isEnabled()).toBe(true)
  })

  it("wait for the usual review once someone turned one down", async () => {
    const { page } = await openPictures()
    await page.getByRole("link", { name: "Avatar", exact: true }).click()
    await page
      .getByRole("button", { name: /^Request changes|^Reject/ })
      .first()
      .click()
    await page.getByRole("link", { name: "Back to the first pictures" }).click()

    await expect.poll(isShown(page.getByRole("link", { name: "Continue review" }))).toBe(true)
    expect(await page.getByRole("button", { name: "Approve all" }).isVisible()).toBe(false)
  })

  it("keep what someone decided before a newer run replaced the one they looked at", async () => {
    const demo = createDemoSource()
    let hasNewer = false

    const loadRun: ReviewSource["loadRun"] = async (id) => {
      const run = await demo.loadRun(id === "901" ? "900" : id)

      if (!run || !hasNewer) {
        return run
      }

      return id === "901" ? { ...run, id } : { ...run, outcome: "replaced", replacedBy: "901" }
    }

    const { page } = await openPictures({
      loadRun,
      async listRuns() {
        const [[anyRun], run] = await Promise.all([demo.listRuns(), demo.loadRun("900")])
        const first = { ...anyRun!, id: "900", branch: run!.branch, outcome: "review" } as const

        return hasNewer
          ? [
              { ...first, id: "901" },
              { ...first, outcome: "replaced" }
            ]
          : [first]
      }
    })

    await page.getByRole("link", { name: "Avatar", exact: true }).click()
    await page
      .getByRole("button", { name: /^Request changes|^Reject/ })
      .first()
      .click()
    await page.getByRole("link", { name: "Back to the first pictures" }).click()
    await expect.poll(isShown(page.getByRole("link", { name: "Continue review" }))).toBe(true)

    hasNewer = true
    await page.goto(new URL("/runs/901/first-pictures", page.url()).href)
    await expect.poll(isShown(page.getByRole("link", { name: "Continue review" }))).toBe(true)
    expect(await page.getByRole("button", { name: "Approve all" }).isVisible()).toBe(false)
  })

  it("open the usual review for a run that has its answer", async () => {
    const { page } = await openApp("/runs/1042/first-pictures")

    await expect.poll(pathOf(page)).toMatch(/^\/runs\/1042\/./)
  })
})

describe("someone who can’t approve the first pictures", () => {
  const refusing = (reason: "cannotPush" | "notConnected" | "viewer"): Partial<ReviewSource> => ({
    loadReviewAccess: async () => ({
      repository: { name: "contoso/web-ui", url: "https://github.com/contoso/web-ui" },
      folder: null,
      refusal: { reason, message: "" }
    })
  })

  it.each([
    ["viewer", "You’re a viewer in this project. Admins can change that."],
    ["cannotPush", "To approve, you need write access to contoso/web-ui."]
  ] as const)("learns why before trying: %s", async (reason, message) => {
    const { page } = await openPictures(refusing(reason))

    await expect.poll(isShown(page.getByText(message))).toBe(true)
    expect(await page.getByRole("button", { name: "Copy link" }).isVisible()).toBe(true)
    expect(await page.getByRole("button", { name: "Approve all" }).isVisible()).toBe(false)
  })

  it("connects GitHub, and comes back to them", async () => {
    let isConnected = false

    const { page } = await openApp(PAGE, {
      source: {
        loadReviewAccess: async () => ({
          repository: null,
          folder: null,
          refusal: isConnected ? null : { reason: "notConnected", message: "" }
        })
      },
      signIn: async (request) => {
        const { pathname, searchParams } = new URL(request.url)

        if (pathname !== "/auth/connections/github.com") {
          return demoSignIn(request)
        }

        isConnected = true

        return new Response(null, {
          status: 302,
          headers: { location: `${searchParams.get("page")}?connection=connected` }
        })
      }
    })

    await page.getByRole("link", { name: "Connect GitHub" }).click()
    await expect.poll(isShown(page.getByRole("button", { name: "Approve all" }))).toBe(true)
    await expect.poll(isShown(page.getByText("GitHub is connected"))).toBe(true)
    expect(pathOf(page)()).toBe(PAGE)
  })

  it("learns it afterwards when nobody could tell before", async () => {
    const { page } = await openPictures({
      submitReview: async () => {
        throw new ReviewRefusedError("notConnected", "Connect your GitHub account to review changes.")
      }
    })

    await approve(page)
    await expect.poll(isShown(page.getByRole("dialog", { name: "Let Refracto save your approval" }))).toBe(true)
  })
})
