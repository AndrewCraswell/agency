import type { TeamProjects } from "@better-apps/refracto/review/model"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import type { ProjectState } from "./database/schema.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords, type OrganizationRecords } from "./organizationRecords.ts"
import { projectLists, type Look, type ProjectLists, type RunCheck } from "./projectLists.ts"
import type { Role } from "./role.ts"

const ADA = { id: "user_ada", email: "ada@contoso.example" }
const LOOK: Look = { person: ADA, openId: null, doLater: () => undefined }
const NO_RUNS = { newestRun: null, waiting: null, storyCount: null, pictures: [], runs: "" }

let records: OrganizationRecords
let roles: Map<string, Role>
let lists: ProjectLists
let checkRuns: (ids: readonly string[]) => Promise<void>

beforeEach(async () => {
  checkRuns = async () => undefined
  records = organizationRecords(await memoryDatabase())
  roles = new Map([["org_contoso", "reviewer"]])
  lists = projectLists({
    records,
    members: { listRoles: async () => roles },
    checkRuns: async (ids) => checkRuns(ids),
    cleanUp: async () => undefined
  })
  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
  await records.addOrganization({ id: "fabrikam", workosId: "org_fabrikam", name: "Fabrikam" })
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function addProject(name: string, state: Partial<ProjectState> = {}, organizationId = "contoso", place = {}) {
  const usual = { host: "github.com", repositoryId: name, repository: `${organizationId}/${name}`, folder: "" }
  const id = (await records.addProject({ organizationId, name, ...usual, isOpenToEveryone: true, ...place }))!
  await records.saveState(id, { ...NO_RUNS, ...state })

  return id
}

const ranAt = (startedAt: string, outcome: "approved" | "rejected" = "approved") => ({
  storyCount: 7,
  newestRun: { outcome, startedAt }
})

const namesIn = ({ name, projectCount, projects }: TeamProjects) => [
  name,
  projectCount,
  projects.map((project) => project.name)
]

it("shows the first three projects of each team, by what they need", async () => {
  const cards = [
    await addProject("new"),
    await addProject("old", ranAt("2026-01-01")),
    await addProject("recent", ranAt("2026-02-01")),
    await addProject("broken", ranAt("2026-01-02", "rejected")),
    await addProject("open", { ...ranAt("2026-01-03"), waiting: { count: 2, startedAt: "2026-01-03" } })
  ]

  const team = await records.addTeam({ organizationId: "contoso", name: "Cards", projects: cards })
  const [organization] = await lists.list(LOOK)

  expect(organization!.teams.map(namesIn)).toEqual([["Cards", 5, ["open", "broken", "new"]]])
  expect(namesIn((await lists.loadTeam(LOOK, team))!)).toEqual(["Cards", 5, ["open", "broken", "new", "recent", "old"]])
})

it("starts with someone's own teams, and ends with what is in no team", async () => {
  const [cart, search, blog] = [await addProject("cart"), await addProject("search"), await addProject("blog")]
  await records.addTeam({ organizationId: "contoso", name: "Cart", projects: [cart] })
  await records.addTeam({ organizationId: "contoso", name: "Search", projects: [search, cart], people: [ADA.id] })
  const [organization] = await lists.list({ ...LOOK, openId: blog })

  expect(organization!.teams.map(namesIn)).toEqual([
    ["Search", 2, ["cart", "search"]],
    ["Cart", 1, ["cart"]],
    [null, 1, ["blog"]]
  ])
  expect(organization!.projects).toEqual([])
  expect(organization!.teams[2]!.projects[0]!.isOpen).toBe(true)
})

it("tells what is in no team apart when someone works in two organizations", async () => {
  roles.set("org_fabrikam", "viewer")

  for (const organization of ["contoso", "fabrikam"]) {
    const projects = [await addProject(`${organization} app`, {}, organization)]
    await records.addTeam({ organizationId: organization, name: "Apps", projects })
    await addProject(`${organization} blog`, {}, organization)
  }

  const organizations = await lists.list(LOOK)
  const [ofContoso, ofFabrikam] = organizations.map(({ teams }) => teams.at(-1)!.id)

  expect(await lists.loadTeam(LOOK, ofContoso!)).toMatchObject({
    canCreate: true,
    projects: [{ name: "contoso blog" }]
  })
  expect(await lists.loadTeam(LOOK, ofFabrikam!)).toMatchObject({
    canCreate: false,
    projects: [{ name: "fabrikam blog" }]
  })
})

it("searches in the names of projects, repositories, and teams", async () => {
  const [cart, search] = [await addProject("cart"), await addProject("search")]
  await records.addTeam({ organizationId: "contoso", name: "Checkout", projects: [cart, search] })

  const find = async (text: string) => (await lists.list(LOOK, { text }))[0]!.teams.map(namesIn)

  expect(await find("CART")).toEqual([["Checkout", 1, ["cart"]]])
  expect(await find("contoso/sea")).toEqual([["Checkout", 1, ["search"]]])
  expect(await find("check")).toEqual([["Checkout", 2, ["cart", "search"]]])
  expect(await find("nothing like this")).toEqual([["Checkout", 0, []]])
})

it("leads whoever can create projects to the setup of one that nobody has run", async () => {
  const isSettingUp = async () => (await lists.list(LOOK))[0]!.projects.map((project) => project.isSettingUp)
  const id = await addProject("counted", { isSettingUp: true })

  expect(await isSettingUp()).toEqual([true])

  roles.set("org_contoso", "viewer")

  expect(await isSettingUp()).toEqual([false])

  roles.set("org_contoso", "admin")
  await records.saveState(id, { ...NO_RUNS, isSettingUp: false, runs: "started" })

  expect(await isSettingUp()).toEqual([false])
})

it("leads nobody to the setup of a project that they were only invited to", async () => {
  roles.set("org_contoso", "reviewer")
  const place = { host: "github.com", repositoryId: "secret", repository: "contoso/secret", folder: "" }
  const project = { organizationId: "contoso", name: "secret", ...place, isOpenToEveryone: false }
  const id = (await records.addProject(project))!
  await records.saveState(id, { ...NO_RUNS, isSettingUp: true })
  await records.inviteGuest(id, ADA.email, "reviewer")

  expect((await lists.list(LOOK))[0]!.projects).toMatchObject([{ name: "secret", isSettingUp: false }])
})

it("finds every project of a repository, and only those that the person can open", async () => {
  const inShop = (folder: string) => ({ repositoryId: "shop", repository: "Contoso/shop", folder })
  const projects: string[] = []

  for (const name of ["app", "blog", "cart", "docs"]) {
    projects.push(await addProject(name, {}, "contoso", inShop(name)))
  }

  roles.set("org_contoso", "viewer")
  await addProject("shopping")
  await addProject("secret", {}, "contoso", { ...inShop("secret"), isOpenToEveryone: false })
  await addProject("elsewhere", {}, "contoso", { ...inShop("app"), host: "git.contoso.example" })

  const find = async (host: string | null) => {
    const [organization] = await lists.list(LOOK, { repository: { host, path: "contoso/Shop" } })

    return [...organization!.projects, ...organization!.teams.flatMap((team) => team.projects)]
      .map(({ name, folder }) => `${name} in ${folder}`)
      .toSorted((first, second) => first.localeCompare(second))
  }

  const all = ["app in app", "blog in blog", "cart in cart", "docs in docs"]
  expect(await find("GitHub.com")).toEqual(all)
  expect(await find("gitlab.com")).toEqual([])
  expect(await find(null)).toEqual([...all, "elsewhere in app"])

  await records.addTeam({ organizationId: "contoso", name: "Shop", projects })
  expect(await find("github.com")).toEqual(all)
})

it("answers with the saved states first, and with new runs when a page asks again", async () => {
  const names = ["app", "blog", "cart", "docs"]
  const ids: string[] = []

  for (const name of names) {
    ids.push(await addProject(name, ranAt("2026-01-01")))
  }

  const team = await records.addTeam({ organizationId: "contoso", name: "Shop", projects: ids })
  const checks: (readonly string[])[] = []

  checkRuns = async (projectIds) => {
    checks.push(projectIds)
    await Promise.all(projectIds.map((id) => records.saveState(id, { ...NO_RUNS, ...ranAt("2026-02-01") })))
  }

  const listDates = async (check: RunCheck) =>
    (await lists.list(LOOK, { check }))[0]!.teams[0]!.projects.map(({ newestRun }) => newestRun?.startedAt)

  expect(await listDates("never")).toEqual(Array(3).fill("2026-01-01"))
  expect(checks).toEqual([])
  // The page shows three of the four, and here it doesn't matter which.
  expect(await listDates("before")).toEqual(Array(4).fill("2026-02-01"))
  expect(checks.map((projectIds) => projectIds.toSorted())).toEqual([ids.toSorted()])

  await records.saveState(ids[0]!, { ...NO_RUNS, ...ranAt("2026-01-01") })
  expect((await lists.loadTeam(LOOK, team, "before"))!.projects[0]!.newestRun?.startedAt).toBe("2026-02-01")
  expect(checks).toHaveLength(2)
})

it("goes on looking for new runs after someone left the page, and shows the saved states when it can't", async () => {
  await addProject("app", ranAt("2026-01-01"))
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  checkRuns = async () => Promise.reject(new Error("The storage is away."))
  const later: Promise<void>[] = []

  const [organization] = await lists.list({ ...LOOK, doLater: (work) => later.push(work) }, { check: "before" })

  expect(organization!.projects[0]!.newestRun?.startedAt).toBe("2026-01-01")
  expect(later).toHaveLength(2)
})
