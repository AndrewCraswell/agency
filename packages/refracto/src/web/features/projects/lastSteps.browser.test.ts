import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { CHECK, demoLastSteps, MERGED } from "../../../../demo/demoLastSteps.ts"
import type { LastSteps } from "../../../review/model.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const PAGE = "/runs/last-steps"
const BAR = "Refracto doesn’t block anything yet."

const openApp = prepareApp()

const withSteps = (change: Partial<LastSteps> = {}) => ({
  source: { loadLastSteps: async () => ({ ...demoLastSteps(new Date().toISOString()), ...change }) }
})

const step = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title })

describe("the last steps", () => {
  it("come after the first pictures, and can wait", async () => {
    const { page } = await openApp("/runs/900/first-pictures")
    await page.getByRole("button", { name: "Approve all" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click()

    await expect.poll(pathOf(page)).toBe(PAGE)
    await expect.poll(isShown(page.getByRole("heading", { name: "Almost done" }))).toBe(true)
    await expect.poll(isShown(step(page, "First pictures approved").getByLabel("Done"))).toBe(true)

    await page.getByRole("button", { name: "Go to runs" }).click()
    await expect.poll(isShown(page.getByText(BAR))).toBe(true)
    await page.getByRole("button", { name: "Finish setup" }).click()
    await expect.poll(pathOf(page)).toBe(PAGE)
  })

  it("say so when their project didn’t load", async () => {
    const { page } = await openApp(PAGE, {
      source: { ...withSteps().source, loadProject: () => Promise.reject(new Error("The database is busy.")) }
    })

    await expect.poll(isShown(page.getByRole("heading", { name: "This project didn’t load" }))).toBe(true)
    await expect.poll(isShown(page.getByRole("button", { name: "Try again" }))).toBe(true)
  })

  it("lead to the pull request, and then to the branch rules", async () => {
    const { page } = await openApp(PAGE, withSteps())
    const rules = page.getByRole("link", { name: "Open branch rules" })

    expect(await page.getByRole("link", { name: "Open pull request" }).getAttribute("href")).toBe(
      "https://github.com/contoso/web-ui/pull/412"
    )
    expect(await rules.getAttribute("href")).toBe("https://github.com/contoso/web-ui/settings/rules")

    const { page: merged } = await openApp(PAGE, withSteps(MERGED))
    await expect.poll(isShown(step(merged, "Pull request merged").getByLabel("Done"))).toBe(true)
    await expect.poll(() => merged.getByRole("link", { name: "Open pull request" }).count()).toBe(0)
  })

  it("help someone who can’t change the rules to ask", async () => {
    const { page } = await openApp(PAGE, withSteps({ ...MERGED, canRequireChecks: false }))
    await page.getByRole("button", { name: "Ask an administrator" }).click()
    const dialog = page.getByRole("dialog", { name: "Ask an administrator" })

    await expect.poll(isShown(dialog.getByText(`Could you make “${CHECK}” a required check`))).toBe(true)
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
    await dialog.getByRole("button", { name: "Copy text" }).click()
    await expect.poll(isShown(dialog.getByRole("button", { name: "Copied" }))).toBe(true)
  })

  it("end once the check is required", async () => {
    const { page } = await openApp(PAGE, withSteps({ ...MERGED, requiredChecks: [CHECK] }))

    await expect.poll(isShown(page.getByRole("heading", { name: "Contoso design system is ready" }))).toBe(true)
    await page.getByRole("button", { name: "Go to runs" }).click()
    await expect.poll(pathOf(page)).toBe("/runs")
    await expect.poll(isShown(page.getByRole("heading", { name: "Runs", exact: true }))).toBe(true)
    expect(await page.getByText(BAR).count()).toBe(0)
  })

  it("offer the next Storybook of the repository", async () => {
    const { page } = await openApp(PAGE, withSteps())
    await page.getByRole("button", { name: "Add as a project" }).click()

    await expect.poll(pathOf(page)).toBe("/projects/new")
    expect(new URL(page.url()).searchParams.get("repository")).toBe("contoso/web-ui")
  })

  it("aren’t there where nothing is left to set up", async () => {
    const { page } = await openApp(PAGE, { source: { loadLastSteps: async () => null } })

    await expect.poll(pathOf(page)).toBe("/runs")
  })
})
