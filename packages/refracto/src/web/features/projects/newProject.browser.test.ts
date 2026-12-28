import type { Page } from "playwright"
import { expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { NewProjectOptions } from "../../../review/model.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const PAGE = "/projects/new"
const NARROW = 800

const openApp = prepareApp()

/** The demo, with a note of every project that someone creates. */
function watchCreated(change: Partial<ReviewSource> = {}) {
  const demo = createDemoSource()
  const createProject = vi.fn<ReviewSource["createProject"]>((project) => demo.createProject(project))

  return { createProject, source: { ...demo, ...change, createProject } }
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

const chooseRepository = (page: Page, name: string) =>
  page.getByRole("region", { name: "Repository" }).getByLabel(name, { exact: true }).click()

it("creates a project for the Storybook, the name, and the teams that someone chose", async () => {
  const { source, createProject } = watchCreated()
  const { page } = await openApp(PAGE, { source })

  await page.getByRole("radio", { name: /Contoso illustrations/ }).check()
  await page.getByRole("textbox", { name: "Project name" }).fill("Pictures")
  await page.getByRole("combobox", { name: "Teams" }).click()
  await page.getByRole("menuitemcheckbox", { name: "Loyalty" }).click()
  await page.getByRole("menuitemcheckbox", { name: "Booking" }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("combobox", { name: "Who can open it" }).click()
  await page.getByRole("option", { name: "Only Booking and Loyalty" }).click()
  await button(page, "Create project").click()

  await expect.poll(pathOf(page)).toMatch(/^\/projects\/setup\/\w+$/)
  await expect.poll(isShown(page.getByRole("heading", { name: "Pictures", exact: true }))).toBe(true)
  expect(createProject).toHaveBeenCalledExactlyOnceWith({
    organizationId: "contoso",
    repository: "contoso/web-ui",
    folder: "packages/illustrations",
    name: "Pictures",
    teamIds: ["booking", "loyalty"],
    isOpenToEveryone: false
  })
})

it("only searches when someone presses Enter in the search for a Storybook", async () => {
  const many = ["cards", "charts", "forms", "icons", "maps", "menus", "tables"].map((name) => ({
    folder: `packages/${name}`,
    name,
    storyFiles: 3,
    project: null
  }))

  const { source, createProject } = watchCreated({ findStorybooks: async () => many })
  const { page } = await openApp(PAGE, { source })
  const search = page.getByRole("searchbox", { name: "Find a Storybook" })

  await search.fill("map")
  await search.press("Enter")
  await expect.poll(() => page.getByRole("radio").count()).toBe(1)

  expect(createProject).not.toHaveBeenCalled()
  expect(pathOf(page)()).toBe(PAGE)
})

it("shows a new project in the block of its team", async () => {
  const { page } = await openApp(PAGE)

  await page.getByRole("combobox", { name: "Teams" }).click()
  await page.getByRole("menuitemcheckbox", { name: "Loyalty" }).click()
  await page.keyboard.press("Escape")
  await button(page, "Create project").click()

  await page.getByRole("link", { name: "Back to projects" }).click()
  await page.getByRole("tab", { name: "All teams" }).click()
  const team = page.getByRole("region", { name: "Loyalty" })
  await expect.poll(isShown(team.getByRole("group", { name: "Contoso data grid" }))).toBe(true)
})

it("doesn't create a project that nobody could open", async () => {
  const { source, createProject } = watchCreated()
  const { page } = await openApp(PAGE, { source })

  await page.getByRole("combobox", { name: "Who can open it" }).click()
  await page.getByRole("option", { name: "Only its teams" }).click()

  await expect.poll(isShown(page.getByText("Choose a team, or open it to everyone."))).toBe(true)
  await button(page, "Create project").click({ force: true })
  expect(createProject).not.toHaveBeenCalled()
})

it("keeps the repository in the address, and suggests the name of its Storybook", async () => {
  const { page } = await openApp(PAGE)
  const name = page.getByRole("textbox", { name: "Project name" })

  await expect.poll(() => name.inputValue()).toBe("Contoso data grid")
  await chooseRepository(page, "travel-guides")
  await expect.poll(() => name.inputValue()).toBe("travel-guides")

  await page.reload()
  await expect.poll(() => name.inputValue()).toBe("travel-guides")
})

it("takes the top of the repository, which is open when nobody picks a folder", async () => {
  const createProject = vi.fn<ReviewSource["createProject"]>(async () => ({ projectId: "one" }))
  const { page } = await openApp(PAGE, { source: { createProject, findStorybooks: async () => [] } })

  await button(page, "Choose a folder").click()
  await button(page, "Choose").click()
  await button(page, "Create project").click()

  await expect.poll(() => createProject.mock.calls).toMatchObject([[{ folder: "" }]])
})

it("takes a folder where it found no Storybook", async () => {
  const { source, createProject } = watchCreated()
  const { page } = await openApp(`${PAGE}?repository=contoso/booking-api`, { source })

  await button(page, "Choose a folder").click()
  await button(page, "Open packages").click()
  await page.getByRole("dialog").getByLabel("tokens", { exact: true }).click()
  await button(page, "Choose").click()
  await button(page, "Create project").click()

  await expect.poll(isShown(page.getByRole("heading", { name: "tokens" }))).toBe(true)
  expect(createProject.mock.calls).toMatchObject([[{ folder: "packages/tokens", name: "tokens" }]])
})

it("says when the folder already is a project, and goes back to the choice", async () => {
  const { page } = await openApp(`${PAGE}?repository=contoso/brand-assets`)

  await button(page, "Create project").click()
  await expect.poll(isShown(page.getByText("contoso/brand-assets is already a project"))).toBe(true)

  await button(page, "Choose another Storybook").click()
  await expect.poll(isShown(button(page, "Create project"))).toBe(true)
})

it("shows one step at a time in a narrow window", async () => {
  const { page } = await openApp(PAGE, { width: NARROW })

  await chooseRepository(page, "marketing-site")
  expect(await page.getByRole("region", { name: "Storybook" }).count()).toBe(0)

  await button(page, "Next").click()
  await expect.poll(isShown(page.getByRole("radio", { name: /marketing-site/ }))).toBe(true)

  await button(page, "Change").click()
  await expect.poll(isShown(page.getByRole("searchbox", { name: "Find a repository" }))).toBe(true)
})

it("leads to GitHub first, and back to this page", async () => {
  const demo = createDemoSource()

  const { page } = await openApp(PAGE, {
    source: {
      loadNewProjectOptions: async (): Promise<NewProjectOptions> => ({
        ...(await demo.loadNewProjectOptions()),
        isConnected: false
      })
    }
  })

  const connect = page.getByRole("link", { name: "Connect GitHub" })

  await expect
    .poll(() => connect.getAttribute("href"))
    .toBe(`/auth/connections/github.com?${new URLSearchParams({ page: PAGE }).toString()}`)
})
