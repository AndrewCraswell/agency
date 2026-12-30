import type { Page } from "playwright"
import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { OrganizationProjects, ProjectSummary } from "../../../review/model.ts"
import { pathOf, prepareApp } from "../../testing/prepareApp.ts"
import { failsToAnswer, withLongNames } from "../../testing/sources.ts"

const openApp = prepareApp()

const namesOf = (page: Page) => () =>
  page.getByRole("group").evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label")))

const teamsOf = (page: Page) => () => page.getByRole("heading", { level: 2 }).allTextContents()

it("starts with the person’s own teams, and shows all of them after a click", async () => {
  const { page } = await openApp("/projects")

  await expect.poll(teamsOf(page)).toEqual(["Booking", "Design systems", "Payments"])

  await page.getByRole("tab", { name: "All teams" }).click()
  await expect
    .poll(teamsOf(page))
    .toEqual(["Booking", "Design systems", "Payments", "Internal tools", "Loyalty", "Storefront", "No team"])

  await page.reload()
  await expect.poll(teamsOf(page)).toHaveLength(7)
})

it("looks for a project in every team, and goes back to the person’s own teams after it", async () => {
  const { page } = await openApp("/projects")
  const search = page.getByRole("searchbox", { name: "Find a project" })

  await search.fill("charts")
  await expect.poll(teamsOf(page)).toEqual(["Design systems", "Internal tools"])
  await expect.poll(namesOf(page)).toEqual(["Contoso charts", "Contoso charts"])
  expect(await page.getByRole("tab", { name: "All teams", selected: true }).count()).toBe(1)

  await page.reload()
  await expect.poll(namesOf(page)).toHaveLength(2)

  await search.fill("bokking")
  await page.getByRole("button", { name: "Clear search" }).click()
  await expect.poll(teamsOf(page)).toEqual(["Booking", "Design systems", "Payments"])
})

it("opens a team with what someone looked for, unless that was the team itself", async () => {
  const { page } = await openApp("/projects", { source: createDemoSource({ isCrowded: true }) })
  const search = page.getByRole("searchbox", { name: "Find a project" })
  const showAll = page.getByRole("link", { name: /^Show all/ })

  await search.fill("service 11")
  await page.getByRole("link", { name: "Show all 8 projects" }).click()
  await expect.poll(pathOf(page)).toBe("/projects/teams/design-systems")
  await expect.poll(namesOf(page)).toHaveLength(8)

  await page.getByRole("link", { name: "Back to projects" }).click()
  await search.fill("design systems")
  await expect.poll(teamsOf(page)).toEqual(["Design systems"])
  await showAll.click()
  await expect.poll(namesOf(page)).toHaveLength(121)
})

it("opens the runs of a project with the keyboard", async () => {
  const { page } = await openApp("/projects")

  await page.getByRole("link", { name: "Contoso design system" }).press("Enter")

  await expect.poll(pathOf(page)).toBe("/runs")
})

it("loads the app again at the address of another project", async () => {
  const { page } = await openApp("/projects")

  await page.getByRole("link", { name: "Contoso Air booking" }).first().click()

  await expect.poll(pathOf(page)).toMatch(/^\/projects\/[a-z\d]+\/runs$/)
})

it("knows who is signed in while no project is open, and lets them sign out", async () => {
  const { page } = await openApp("/projects", { source: { loadProject: failsToAnswer } })

  await page.getByRole("button", { name: "Account, Alex Kim" }).click()
  await page.getByText("alex@contoso.com").waitFor()
  await page.getByRole("menuitem", { name: "Sign out" }).click()

  await expect.poll(pathOf(page)).toBe("/sign-in")
})

it("stays in the open project on the pages with all projects", async () => {
  const { page } = await openApp("/projects/shop/runs", { source: createDemoSource({ isCrowded: true }) })
  const asked: string[] = []
  page.on("request", (request) => asked.push(new URL(request.url()).pathname))

  await page.getByRole("navigation", { name: "Main" }).getByText("Projects").click()
  await expect.poll(pathOf(page)).toBe("/projects/shop/projects")
  await expect.poll(teamsOf(page)).toContain("Design systems")

  await page
    .getByRole("link", { name: /^Show all \d+ projects/ })
    .first()
    .click()
  await expect.poll(pathOf(page)).toMatch(/^\/projects\/shop\/projects\/teams\/[^/]+$/)
  await expect.poll(namesOf(page)).not.toHaveLength(0)

  await page.reload()
  await expect.poll(namesOf(page)).not.toHaveLength(0)

  await page.getByRole("link", { name: "Back to projects" }).click()
  await page.getByRole("link", { name: "Contoso design system", exact: true }).click()
  await expect.poll(pathOf(page)).toBe("/projects/shop/runs")
  expect(asked.filter((pathname) => pathname.startsWith("/api/"))).toEqual([])
})

it("asks for a team outside of any project, because “teams” isn’t one", async () => {
  const { page } = await openApp("/projects/teams/design-systems")
  await expect.poll(namesOf(page)).not.toHaveLength(0)

  await page.getByRole("link", { name: "Back to projects" }).click()

  await expect.poll(pathOf(page)).toBe("/projects")
  await expect.poll(teamsOf(page)).toContain("Design systems")
})

it.each([1050, 1211])("shows every name in full when the window is %i pixels wide", async (width) => {
  const demo = createDemoSource()
  const source = { ...demo, ...withLongNames(demo) }

  for (const url of ["/projects", "/projects/teams/design-systems", "/team?tab=teams"]) {
    const { page } = await openApp(url, { source, width })
    await expect.poll(namesOf(page)).not.toHaveLength(0)

    const names = await page
      .getByRole("group")
      .getByRole("link")
      .evaluateAll((links) =>
        links.map((link) => {
          const [text] = link.children

          return { name: link.textContent, isCut: !text || text.scrollWidth > text.clientWidth }
        })
      )

    expect(Math.max(...names.map(({ name }) => name.length))).toBeGreaterThan(60)
    expect(names.filter(({ isCut }) => isCut)).toEqual([])
  }
})

it("takes in new runs by itself, once, and leaves every card in its place", async () => {
  const demo = createDemoSource()
  const checked = Promise.withResolvers<void>()
  let asked = 0

  const change = (organizations: readonly OrganizationProjects[], edit: (project: ProjectSummary) => ProjectSummary) =>
    organizations.map((organization) => ({
      ...organization,
      teams: [],
      projects: organization.teams
        .filter(({ name }) => name === "Payments")
        .flatMap(({ projects }) => projects)
        .map(edit)
    }))

  const { page } = await openApp("/projects", {
    source: {
      async listProjects(text) {
        asked += 1
        const organizations = await demo.listProjects(text)

        if (asked === 1) {
          return change(organizations, (project) => ({ ...project, storyCount: 248, waiting: null }))
        }

        await checked.promise
        const newest = change(organizations, (project) => ({ ...project, storyCount: 255 }))

        return newest.map((organization) => ({ ...organization, projects: organization.projects.toReversed() }))
      }
    }
  })

  await expect.poll(() => page.getByText("248 stories").count()).toBe(2)
  const names = await namesOf(page)()
  expect(await page.getByText("Needs review").count()).toBe(0)

  checked.resolve()
  await expect.poll(() => page.getByText("255 stories").count()).toBe(2)
  expect(await page.getByText("Needs review").count()).toBe(1)
  expect(await namesOf(page)()).toEqual(names)
  expect(asked).toBe(2)
})

it("takes them in when someone comes with a search, too", async () => {
  const demo = createDemoSource()
  const checked = Promise.withResolvers<void>()
  let askedForAll = 0

  const { page } = await openApp("/projects?filter=checkout", {
    source: {
      async listProjects(text) {
        askedForAll += text === "" ? 1 : 0
        const isCheck = askedForAll === 2 && text === ""

        if (isCheck) {
          await checked.promise
        }

        return (await demo.listProjects(text)).map((organization) => ({
          ...organization,
          teams: organization.teams.map((team) => ({
            ...team,
            projects: team.projects.map((project) => ({ ...project, storyCount: isCheck ? 255 : 248 }))
          }))
        }))
      }
    }
  })

  await expect.poll(() => page.getByText("248 stories").count()).toBe(1)
  checked.resolve()
  await expect.poll(() => page.getByText("255 stories").count()).toBe(1)
  expect(await namesOf(page)()).toEqual(["Contoso checkout"])
})

it("keeps the numbers that it has when the look for new runs fails", async () => {
  const demo = createDemoSource()
  let asked = 0

  const { page } = await openApp("/projects/teams/design-systems", {
    source: {
      async loadTeamProjects(id) {
        asked += 1

        return asked === 1 ? demo.loadTeamProjects(id) : failsToAnswer()
      }
    }
  })

  await expect.poll(() => asked).toBe(2)
  await page.waitForLoadState("networkidle")

  expect(await namesOf(page)()).toHaveLength(5)
  expect(await page.getByRole("button", { name: "Try again" }).count()).toBe(0)
})
