import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { ProjectSetup } from "../../../review/model.ts"
import { ReviewRefusedError, type RefusalReason } from "../../../review/reviewRefused.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const PAGE = "/projects/setup/checkin"

const openApp = prepareApp()

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

/** Leaves out the workflow that the demo's repository has already. */
const withoutWorkflow = () => {
  const demo = createDemoSource()

  return {
    async loadProjectSetup(id: string): Promise<ProjectSetup | null> {
      const setup = await demo.loadProjectSetup(id)

      return setup && { ...setup, workflowFile: null }
    }
  }
}

/** Reads the file that GitHub would start with. */
async function readNewFile(page: Page) {
  const link = await page.getByRole("link", { name: "Add on GitHub" }).getAttribute("href")

  return new URL(link ?? "").searchParams.get("value")
}

it("opens from the card of a project that waits for its workflow", async () => {
  const { page } = await openApp("/projects")

  await button(page, "Contoso Air check-in").click()

  await expect.poll(pathOf(page)).toBe(PAGE)
  await expect.poll(isShown(page.getByRole("heading", { name: "Add this job to your file" }))).toBe(true)
})

it("writes the file for the machines that someone chose", async () => {
  const { page } = await openApp(PAGE, { source: withoutWorkflow() })

  await expect.poll(() => readNewFile(page)).toContain("capture-on: refracto")

  await page.getByRole("radio", { name: /GitHub’s machines/ }).check()
  await expect.poll(() => readNewFile(page)).not.toContain("capture-on")

  await page.getByRole("radio", { name: /Your own cloud/ }).check()
  await expect.poll(isShown(page.getByRole("link", { name: "Add on GitHub", disabled: true }))).toBe(true)

  await page.getByLabel("Address of your capture service").fill("https://capture.contoso.com")
  await expect.poll(isShown(page.getByText("Your capture service answered"))).toBe(true)
  await expect.poll(() => readNewFile(page)).toContain("capture-on: https://capture.contoso.com")

  await page.reload()
  await expect.poll(() => readNewFile(page)).toContain("capture-on: https://capture.contoso.com")
})

it("shows every step of both prices, and follows the numbers that someone enters", async () => {
  const { page } = await openApp(PAGE)
  const table = page.getByRole("table", { name: "How the prices are calculated" })

  await page.getByRole("button", { name: /The same on Chromatic \$179–379/ }).click()
  await expect.poll(isShown(table.getByText("240 runs × 250 stories = 60,000 pictures"))).toBe(true)

  await button(page, "Adjust").click()
  await page.getByRole("spinbutton", { name: "Runs a month" }).fill("600")
  await page.getByRole("spinbutton", { name: "Stories" }).fill("1000")
  await button(page, "Save").click()

  await expect.poll(isShown(table.getByText("600 runs × 1,000 stories = 600,000 pictures"))).toBe(true)
  await expect.poll(isShown(page.getByText("on Refracto’s Team or Organization plan"))).toBe(true)

  await page.reload()
  await expect.poll(isShown(page.getByText("About 600 runs a month, 1,000 stories each"))).toBe(true)
})

it("compares the prices for public code too, and links to the free plan that some of it gets", async () => {
  const { page } = await openApp(PAGE, {
    source: { loadProjectUsage: async () => ({ pushes: 240, storyFiles: 41, isPublic: true }) }
  })

  await page.getByRole("button", { name: /The same on Chromatic/ }).click()

  const table = page.getByRole("table", { name: "How the prices are calculated" })
  await expect.poll(isShown(table.getByText("Chromatic", { exact: true }))).toBe(true)
  await expect.poll(isShown(table.getByText("Refracto", { exact: true }))).toBe(true)
  await expect.poll(isShown(page.getByRole("link", { name: "Chromatic’s free plan for open source" }))).toBe(true)
})

it("offers the Storybook of a deleted project again", async () => {
  const { page } = await openApp("/projects/new?repository=contoso/web-ui")
  const dataGrid = page.getByRole("radio", { name: /packages\/data-grid/ })

  await button(page, "Create project").click()
  await expect.poll(pathOf(page)).toMatch(/^\/projects\/setup\//)
  await page.goBack()
  await expect.poll(isShown(page.getByText("packages/data-grid"))).toBe(true)
  await expect.poll(() => dataGrid.count()).toBe(0)

  await page.goForward()
  await button(page, "More").click()
  await page.getByRole("menuitem", { name: "Delete project" }).click()
  await button(page, "Delete").click()
  await expect.poll(pathOf(page)).toBe("/projects")
  await page.goBack()
  await page.goBack()

  await expect.poll(() => dataGrid.count()).toBe(1)
})

it("deletes the project, and goes back to the others", async () => {
  const { page } = await openApp(PAGE)

  await button(page, "More").click()
  await page.getByRole("menuitem", { name: "Delete project" }).click()
  await button(page, "Delete").click()

  await expect.poll(pathOf(page)).toBe("/projects")
  await expect.poll(isShown(page.getByRole("group", { name: "Contoso Air booking" }))).toBe(true)
  expect(await page.getByRole("group", { name: "Contoso Air check-in" }).count()).toBe(0)

  await page.goBack()
  await expect.poll(isShown(page.getByText("This project doesn’t exist"))).toBe(true)
})

describe("someone who can't set up the project", () => {
  const refuse = (reason: RefusalReason, message: string) => ({
    loadProjectSetup: () => Promise.reject(new ReviewRefusedError(reason, message))
  })

  it("can connect GitHub, and comes back to the same project", async () => {
    const { page } = await openApp(`${PAGE}?connection=declined`, {
      source: refuse("notConnected", "Connect your account.")
    })

    const connect = page.getByRole("link", { name: "Connect GitHub" })

    await expect.poll(isShown(page.getByText("Connect GitHub to set up this project"))).toBe(true)
    await expect.poll(isShown(page.getByText("GitHub didn’t connect. Try again."))).toBe(true)
    expect(await connect.getAttribute("href")).toBe(
      `/auth/connections/github.com?${new URLSearchParams({ page: PAGE }).toString()}`
    )
  })

  it("reads why, and gets back to the projects", async () => {
    const { page } = await openApp(PAGE, {
      source: refuse("viewer", "You can look at this project, but not set it up.")
    })

    await expect.poll(isShown(page.getByText("You can look at this project, but not set it up."))).toBe(true)
    await button(page, "All projects").click()
    await expect.poll(pathOf(page)).toBe("/projects")
  })
})
