import type { Page } from "playwright"
import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { PULL_REQUEST } from "../../../../demo/demoFirstRun.ts"
import type { ProjectSetup } from "../../../review/model.ts"
import { ReviewRefusedError, type RefusalReason } from "../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const PAGE = "/projects/setup/checkin"

const openApp = prepareApp()

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

/** Leaves out the workflow that the demo's repository has already. */
const withoutWorkflow = (change: Partial<ProjectSetup> = {}) => {
  const demo = createDemoSource()

  return {
    async loadProjectSetup(id: string): Promise<ProjectSetup | null> {
      const setup = await demo.loadProjectSetup(id)

      return setup && { ...setup, workflowFile: null, ...change }
    }
  }
}

const readNewFile = (page: Page) => page.getByRole("region", { name: "Add this file to your repository" }).innerText()

it("opens from the card of a project that waits for its workflow", async () => {
  const { page } = await openApp("/projects")

  await page.getByRole("link", { name: "Contoso Air check-in" }).click()

  await expect.poll(pathOf(page)).toBe(PAGE)
  await expect.poll(isShown(page.getByRole("heading", { name: "Add this job to your file" }))).toBe(true)
})

it("writes the file for the machines that someone chose", async () => {
  const { page } = await openApp(PAGE, { source: withoutWorkflow() })

  await expect.poll(() => readNewFile(page)).toContain("dashboard:")
  await expect.poll(() => readNewFile(page)).not.toContain("capture-on")

  await page.getByRole("radio", { name: /GitHub’s machines/ }).check()
  await expect.poll(() => readNewFile(page)).toContain("capture-on: github")

  await page.getByRole("radio", { name: /Your own cloud/ }).check()
  await expect.poll(() => button(page, "Open pull request").isDisabled()).toBe(true)

  await page.getByLabel("Address of your capture service").fill("https://capture.contoso.com")
  await expect.poll(isShown(page.getByText("Your capture service answered"))).toBe(true)
  await expect.poll(() => readNewFile(page)).toContain("capture-on: https://capture.contoso.com")

  await page.reload()
  await expect.poll(() => readNewFile(page)).toContain("capture-on: https://capture.contoso.com")
})

describe("the pull request", () => {
  /** Answers the button with this, and remembers what it asked for. */
  async function openPage(open: ReviewSource["openSetupPullRequest"], path = PAGE, change: Partial<ProjectSetup> = {}) {
    const openSetupPullRequest = vi.fn<ReviewSource["openSetupPullRequest"]>(open)
    const { page } = await openApp(path, { source: { ...withoutWorkflow(change), openSetupPullRequest } })

    return { page, openSetupPullRequest }
  }

  it("opens with what someone chose, and the page goes on to its first run", async () => {
    const address = "https://capture.contoso.com"

    const { page, openSetupPullRequest } = await openPage(
      async () => ({ kind: "opened", pullRequest: PULL_REQUEST }),
      `${PAGE}?on=own&address=${encodeURIComponent(address)}`
    )

    await button(page, "Open pull request").click()

    await expect.poll(pathOf(page)).toBe(`${PAGE}/first-run`)
    await expect.poll(isShown(page.getByText("GitHub starts the first run in a moment."))).toBe(true)
    await expect.poll(isShown(page.getByText("Add Refracto #412"))).toBe(true)
    expect(await page.getByRole("link", { name: "View pull request" }).getAttribute("href")).toBe(PULL_REQUEST.url)
    expect(openSetupPullRequest).toHaveBeenCalledExactlyOnceWith("checkin", { captureOn: address })
  })

  it("can change while it is open", async () => {
    const { page, openSetupPullRequest } = await openPage(
      async () => ({ kind: "opened", pullRequest: PULL_REQUEST }),
      `${PAGE}?on=github`,
      { pullRequest: PULL_REQUEST }
    )

    const link = page.getByRole("link", { name: "Add Refracto #412" })
    await expect.poll(isShown(link)).toBe(true)
    expect(await link.getAttribute("href")).toBe(PULL_REQUEST.url)

    await button(page, "Update pull request").click()
    await expect.poll(pathOf(page)).toBe(`${PAGE}/first-run`)
    expect(openSetupPullRequest).toHaveBeenCalledExactlyOnceWith("checkin", { captureOn: "github" })
  })

  it("leaves the way over GitHub's own editor when an admin has to allow it", async () => {
    const settingsUrl = "https://github.com/organizations/contoso/settings/installations/1"
    const { page } = await openPage(async () => ({ kind: "notAllowed", settingsUrl }))
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"])

    await button(page, "Open pull request").click()
    await expect.poll(isShown(page.getByText("A GitHub admin of contoso has to allow this first."))).toBe(true)

    await button(page, "Copy link for an admin").click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(settingsUrl)

    const editor = page.getByRole("link", { name: "Add on GitHub" })
    expect(new URL((await editor.getAttribute("href")) ?? "").pathname).toMatch(/\/new\/main$/)
  })

  it("leaves the same way when the repository takes no new branch", async () => {
    const { page } = await openPage(async () => ({ kind: "branchRefused" }))

    await button(page, "Open pull request").click()
    await expect.poll(isShown(page.getByText(/doesn’t let Refracto add a branch\.$/))).toBe(true)
    await expect.poll(isShown(page.getByRole("link", { name: "Add on GitHub" }))).toBe(true)
  })

  it("can be tried again", async () => {
    let isAnswering = false

    const { page } = await openPage(async () => {
      if (!isAnswering) {
        throw new Error("GitHub isn’t answering right now.")
      }

      return { kind: "opened", pullRequest: PULL_REQUEST }
    })

    await button(page, "Open pull request").click()
    await expect.poll(isShown(page.getByText("GitHub isn’t answering. Try again in a minute."))).toBe(true)

    isAnswering = true
    await button(page, "Try again").click()
    await expect.poll(pathOf(page)).toBe(`${PAGE}/first-run`)
  })

  it("needs a new connection when GitHub forgot the old one", async () => {
    const { page } = await openPage(() =>
      Promise.reject(new ReviewRefusedError("connectionExpired", "Your GitHub account isn’t connected any more."))
    )

    await button(page, "Open pull request").click()
    await expect.poll(isShown(page.getByText("Your GitHub account isn’t connected any more."))).toBe(true)
    expect(await page.getByRole("link", { name: "Connect GitHub" }).getAttribute("href")).toContain(
      encodeURIComponent(PAGE)
    )
  })

  it("isn't for someone who can't push, who can send the page to others", async () => {
    const { page } = await openPage(async () => ({ kind: "branchRefused" }), PAGE, { canPush: false })

    await expect.poll(isShown(page.getByText(/^On GitHub, you can look at .+ but not push to it\.$/))).toBe(true)
    await expect.poll(isShown(button(page, "Copy link to this page"))).toBe(true)
    expect(await button(page, "Open pull request").count()).toBe(0)
  })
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
    await page.getByRole("link", { name: "All projects" }).click()
    await expect.poll(pathOf(page)).toBe("/projects")
  })
})
