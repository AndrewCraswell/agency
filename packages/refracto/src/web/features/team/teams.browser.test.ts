import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { OrganizationTeamDetails } from "../../../review/model.ts"
import { notImplemented } from "../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()

/** The demo, with something about each team changed. */
function withTeam(change: (team: OrganizationTeamDetails) => Partial<OrganizationTeamDetails>): ReviewSource {
  const demo = createDemoSource()

  return {
    ...demo,
    async loadOrganizationTeam(id) {
      const team = await demo.loadOrganizationTeam(id)

      return team && { ...team, ...change(team) }
    }
  }
}

/**
 * A hosted dashboard knows someone by their address in a review, and by the ID of their account in the organization.
 */
function asHosted(): ReviewSource {
  const demo = createDemoSource()

  return {
    ...demo,
    async loadProject() {
      const project = await demo.loadProject()

      return { ...project, me: { ...project.me, id: project.me.email ?? project.me.id } }
    }
  }
}

const namesIn = async (source: ReviewSource, id: string) => {
  const team = await source.loadOrganizationTeam(id)

  return { people: team?.people.map(({ person }) => person.name), projects: team?.projects.map(({ name }) => name) }
}

const chooseIn = async (page: Page, name: string, action: string) => {
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("checkbox", { name }).click()
  await dialog.getByRole("button", { name: action }).click()
  await expect.poll(() => dialog.count()).toBe(0)
}

async function pick(page: Page, field: string, text: string, option: string) {
  const input = page.getByRole("combobox", { name: field })
  await input.click()
  await input.fill(text)
  await page.getByRole("option", { name: option }).click()
}

describe("an organization's teams", () => {
  it("are on the team page, next to the reviews", async () => {
    const { page } = await openApp("/team")
    await page.getByRole("tab", { name: "Teams" }).click()
    await page.getByRole("searchbox", { name: "Find a team" }).fill("pay")
    await expect.poll(isShown(page.getByRole("button", { name: "Booking" }))).toBe(false)

    await page.getByRole("button", { name: "Payments" }).click()
    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "Payments" }))).toBe(true)

    await page.getByRole("button", { name: "Back to teams" }).click()
    await expect.poll(isShown(page.getByRole("button", { name: "Booking" }))).toBe(true)
  })

  it("stay out of the way where they aren’t available", async () => {
    const { page } = await openApp("/team", {
      source: { listOrganizationTeams: async () => notImplemented("organizationTeams") }
    })

    await expect.poll(isShown(page.getByRole("heading", { name: "Who looks after what" }))).toBe(true)
    expect(await page.getByRole("tab", { name: "Teams" }).count()).toBe(0)
  })

  it("can get a new one, with whoever makes it and the chosen projects", async () => {
    const { page, source } = await openApp("/team?tab=teams")
    await page.getByRole("button", { name: "New team" }).click()
    await page.getByRole("textbox", { name: "Name" }).fill("Booking")
    await expect.poll(isShown(page.getByText("There is already a team called Booking."))).toBe(true)

    await page.getByRole("textbox", { name: "Name" }).fill("Travel")
    await pick(page, "People", "mona", "Mona Kane")
    await pick(page, "Projects", "miles", "Contoso miles")
    await page.getByRole("button", { name: "Create team" }).click()

    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "Travel" }))).toBe(true)

    expect(await namesIn(source, pathOf(page)().split("/").at(-1) ?? "")).toEqual({
      people: ["Ada Kowalski", "Mona Kane"],
      projects: ["Contoso miles"]
    })
  })

  it("knows who makes a team on a hosted dashboard, and lets them leave", async () => {
    const { page, source } = await openApp("/team?tab=teams", { source: asHosted() })
    await page.getByRole("button", { name: "New team" }).click()
    await page.getByRole("textbox", { name: "Name" }).fill("Travel")
    await expect.poll(isShown(page.getByRole("dialog").getByText("You", { exact: true }))).toBe(true)
    await page.getByRole("button", { name: "Create team" }).click()
    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "Travel" }))).toBe(true)

    const id = pathOf(page)().split("/").at(-1) ?? ""
    expect((await namesIn(source, id)).people).toEqual(["Ada Kowalski"])

    await page.getByRole("button", { name: "Leave Travel" }).click()
    await expect.poll(async () => (await namesIn(source, id)).people).toEqual([])
  })

  it("waits with a new one until it knows who makes it", async () => {
    const demo = asHosted()
    let isAway = true

    const { page } = await openApp("/team?tab=teams", {
      source: {
        ...demo,
        listOrganizationPeople: async () =>
          isAway ? Promise.reject(new Error("Not now")) : demo.listOrganizationPeople()
      }
    })

    await page.getByRole("button", { name: "New team" }).click()
    await page.getByRole("textbox", { name: "Name" }).fill("Travel")
    const create = page.getByRole("button", { name: "Create team" })
    await expect.poll(isShown(page.getByText("The names didn’t load."))).toBe(true)
    expect(await create.getAttribute("aria-disabled")).toBe("true")

    isAway = false
    await page.getByRole("button", { name: "Try again" }).click()
    await expect.poll(isShown(page.getByRole("dialog").getByText("You", { exact: true }))).toBe(true)
    await create.click()
    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "Travel" }))).toBe(true)
  })
})

describe("one team", () => {
  it("gets several people at once, and gives back someone who was removed", async () => {
    const { page, source } = await openApp("/team/booking")
    await page.getByRole("button", { name: "Add people" }).click()
    await page.getByRole("dialog").getByRole("checkbox", { name: "Kat Larsson" }).click()
    await page.getByRole("searchbox", { name: "Find a person" }).fill("mona")
    await chooseIn(page, "Mona Kane", "Add people")
    await expect.poll(async () => (await namesIn(source, "booking")).people).toContain("Kat Larsson")
    expect((await namesIn(source, "booking")).people).toContain("Mona Kane")

    await page.getByRole("button", { name: "Remove Daisy Phillips" }).click()
    await expect.poll(async () => (await namesIn(source, "booking")).people).not.toContain("Daisy Phillips")

    await page.getByRole("button", { name: "Undo" }).click()
    await expect.poll(async () => (await namesIn(source, "booking")).people).toContain("Daisy Phillips")
  })

  it("gets projects, and gives one back with its choice", async () => {
    const { page, source } = await openApp("/team/booking")

    const findProject = async (name: string) =>
      (await source.loadOrganizationTeam("booking"))?.projects.find((project) => project.name === name)

    await page.getByRole("button", { name: "Add project" }).click()
    await chooseIn(page, "Contoso miles", "Add projects")
    await page.getByRole("combobox", { name: "Approval of Contoso miles" }).click()
    await page.getByRole("option", { name: "Must approve" }).click()
    await expect.poll(async () => (await findProject("Contoso miles"))?.approval).toBe("must")

    await page.getByRole("button", { name: "Remove Contoso miles" }).click()
    await expect.poll(() => findProject("Contoso miles")).toBeUndefined()

    await page.getByRole("button", { name: "Undo" }).click()
    await expect.poll(async () => (await findProject("Contoso miles"))?.approval).toBe("must")
  })

  it("can’t have to approve when all of its people can only look", async () => {
    const { page } = await openApp("/team/booking", {
      source: withTeam(({ people }) => ({ people: people.map(({ person }) => ({ person, role: "viewer" })) }))
    })

    await page.getByRole("combobox", { name: "Approval of Contoso Air booking" }).click()
    await expect.poll(() => page.getByRole("option", { name: /^Must approve/ }).isDisabled()).toBe(true)
  })

  it("keeps its last approver while a project needs it", async () => {
    const { page, source } = await openApp("/team/design-systems")

    for (const name of ["Kat Larsson", "Mona Kane"]) {
      await page.getByRole("button", { name: `Remove ${name}` }).click()
      await expect.poll(async () => (await namesIn(source, "design-systems")).people).not.toContain(name)
    }

    await page.getByRole("button", { name: "Leave Design systems" }).click()
    await expect.poll(isShown(page.getByText(/^Add another reviewer first/))).toBe(true)
    expect((await namesIn(source, "design-systems")).people).toEqual(["Ada Kowalski"])
  })

  it("isn’t the only way into a new project that everyone can open", async () => {
    const source = createDemoSource()

    await source.createProject({
      organizationId: "contoso",
      repository: "contoso/new-app",
      folder: "",
      name: "Contoso new app",
      teamIds: ["booking"],
      isOpenToEveryone: true
    })

    const team = await source.loadOrganizationTeam("booking")
    expect(team?.projects.find(({ name }) => name === "Contoso new app")?.isOnlyHere).toBe(false)
  })

  it("can’t have the name of another one, also when it gets a new name", async () => {
    const { page } = await openApp("/team/booking")
    await page.getByRole("button", { name: "More" }).click()
    await page.getByRole("menuitem", { name: "Rename" }).click()
    const field = page.getByRole("textbox", { name: "Name" })
    await field.fill("payments")
    await expect.poll(isShown(page.getByText("There is already a team called payments."))).toBe(true)

    await field.fill("booking")
    await page.getByRole("dialog").getByRole("button", { name: "Rename" }).click()
    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "booking" }))).toBe(true)
  })

  it("can have another name", async () => {
    const { page } = await openApp("/team/booking")
    await page.getByRole("button", { name: "More" }).click()
    await page.getByRole("menuitem", { name: "Rename" }).click()
    await page.getByRole("textbox", { name: "Name" }).fill("Travel booking")
    await page.getByRole("dialog").getByRole("button", { name: "Rename" }).click()

    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "Travel booking" }))).toBe(true)
  })

  it("leaves its projects to everyone when someone deletes it that way", async () => {
    const { page, source } = await openApp("/team/design-systems")
    await page.getByRole("button", { name: "More" }).click()
    await page.getByRole("menuitem", { name: "Delete" }).click()
    await page.getByRole("combobox", { name: /^Who can open/ }).click()
    await page.getByRole("option", { name: "Everyone at Contoso" }).click()
    await page.getByRole("button", { name: "Delete team" }).click()

    await expect.poll(isShown(page.getByRole("button", { name: "Booking" }))).toBe(true)
    expect(await source.loadOrganizationTeam("design-systems")).toBeNull()
    expect(await source.loadProjectDetails()).toMatchObject({ teamIds: [], isOpenToEveryone: true })
  })

  it("lets people leave, also when they can’t change it", async () => {
    const { page, source } = await openApp("/team/booking", { source: withTeam(() => ({ canChange: false })) })

    await page.getByRole("button", { name: "Leave team" }).click()
    await expect.poll(async () => (await namesIn(source, "booking")).people).not.toContain("Ada Kowalski")
    await expect.poll(isShown(page.getByText("You left Booking"))).toBe(true)
    expect(await page.getByRole("button", { name: "Undo" }).count()).toBe(0)
  })
})
