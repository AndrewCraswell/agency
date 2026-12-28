import type { RepositoryAccess } from "@better-apps/refracto/contracts/repositoryHost"
import type { ProjectDetails } from "@better-apps/refracto/review/model"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { accountAt } from "./fixtures/accounts.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords, type OrganizationRecords } from "./organizationRecords.ts"
import { projectDetails, type ProjectDetailsPages } from "./projectDetails.ts"
import type { Role } from "./role.ts"

const ORIGIN = "https://refracto.example.com"

const NO_PROJECT = {
  status: 404,
  body: { message: "There is no such project, or you can’t open it.", code: "notFound" }
}

let records: OrganizationRecords
let roles: Map<string, Role | "inactive">
let access: RepositoryAccess | null
let details: ProjectDetailsPages
let changed: string[]

let shop: string
let design: string
let secret: string

beforeEach(async () => {
  records = organizationRecords(await memoryDatabase())
  roles = new Map([
    ["ada", "admin"],
    ["bob", "reviewer"],
    ["dan", "inactive"]
  ])
  access = { canRead: true, canPush: true, isPrivate: false }
  changed = []

  details = projectDetails({
    records,
    members: { findRole: async (id) => roles.get(id) ?? null },
    hosts: new Map([["forge.example", { address: "forge.example", readAccess: async () => access }]]),
    onChange: (id) => changed.push(id)
  })

  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
  await records.addOrganization({ id: "fabrikam", workosId: "org_fabrikam", name: "Fabrikam" })
  shop = await addProject("Shop", "apps/shop")
  design = await records.addTeam({ organizationId: "contoso", name: "design", people: ["bob"], projects: [shop] })
  secret = await records.addTeam({ organizationId: "contoso", name: "Secret plans" })
})

afterEach(() => void vi.restoreAllMocks())

async function addProject(name: string, folder: string) {
  const place = { host: "forge.example", repositoryId: "1", repository: "contoso/shop", folder }

  return (await records.addProject({ organizationId: "contoso", name, ...place }))!
}

async function ask(name: string, body?: Partial<ProjectDetails>, { isConnected = true } = {}) {
  const accounts = isConnected ? accountAt("forge.example", `@${name}`, name) : new Map()
  const reviewer = { id: name, name, email: `${name}@example.com`, accounts }

  const request = body
    ? new Request(`${ORIGIN}/api/project`, { method: "PATCH", body: JSON.stringify(body) })
    : new Request(`${ORIGIN}/api/project/details`)

  const answer = await details.answer(request, reviewer, shop)

  return answer && { status: answer.status, body: await answer.json() }
}

describe("reading the details", () => {
  it("has every team for an admin, by name", async () => {
    expect(await ask("ada")).toEqual({
      status: 200,
      body: {
        id: shop,
        name: "Shop",
        repository: "contoso/shop",
        isPrivate: false,
        folder: "apps/shop",
        organization: {
          name: "Contoso",
          teams: [
            { id: design, name: "design", isMine: false },
            { id: secret, name: "Secret plans", isMine: false }
          ]
        },
        teamIds: [design],
        isOpenToEveryone: true,
        canChange: true
      }
    })
  })

  it("only names the project's own teams to everyone else in the organization", async () => {
    expect(await ask("bob")).toMatchObject({
      status: 200,
      body: { organization: { teams: [{ id: design, name: "design", isMine: true }] }, canChange: false }
    })
  })

  it("counts a team with all projects", async () => {
    const all = await records.addTeam({ organizationId: "contoso", name: "All", hasAllProjects: true })

    expect(await ask("ada")).toMatchObject({ body: { teamIds: [all, design] } })
  })

  it("tells people from outside nothing, even if the project is open to them", async () => {
    await records.inviteGuest(shop, "kim@example.com", "reviewer")

    expect(await ask("kim")).toEqual(NO_PROJECT)
    expect(await ask("dan")).toEqual(NO_PROJECT)
  })

  it.each([
    ["the repository is private", { canRead: true, canPush: true, isPrivate: true }, true],
    ["the account can't see the repository", { canRead: false, canPush: false, isPrivate: false }, true],
    ["the service isn't answering", null, true],
    ["there is no account", { canRead: true, canPush: true, isPrivate: false }, false]
  ])("counts the repository as private when %s", async (_case, found, isConnected) => {
    access = found

    expect(await ask("ada", undefined, { isConnected })).toMatchObject({ status: 200, body: { isPrivate: true } })
  })
})

describe("changing a project", () => {
  it("changes only what an admin asks for", async () => {
    expect(await ask("ada", { name: " Web shop " })).toEqual({ status: 200, body: {} })
    expect(await ask("ada")).toMatchObject({
      body: { name: "Web shop", folder: "apps/shop", teamIds: [design], isOpenToEveryone: true }
    })

    await ask("ada", { teamIds: [secret] })
    expect(await ask("ada")).toMatchObject({ body: { name: "Web shop", teamIds: [secret], isOpenToEveryone: true } })

    await ask("ada", { isOpenToEveryone: false, teamIds: [] })
    expect(await ask("ada")).toMatchObject({ body: { teamIds: [], isOpenToEveryone: false } })
    expect(changed).toEqual([shop, shop, shop])
  })

  it("leaves other projects of the same teams alone", async () => {
    const blog = await addProject("Blog", "apps/blog")
    const both = await records.addTeam({ organizationId: "contoso", name: "Web", projects: [shop, blog] })
    await ask("ada", { name: "Web shop", teamIds: [] })

    const teams = await records.listAudience({ id: blog, organizationId: "contoso" }, "ada")
    expect(teams.filter(({ hasProject }) => hasProject).map(({ id }) => id)).toEqual([both])
    expect(await records.findProject(blog)).toMatchObject({ name: "Blog" })
  })

  it("never gives the project to a team of another organization, or to one that is gone", async () => {
    const theirs = await records.addTeam({ organizationId: "fabrikam", name: "Theirs" })
    await ask("ada", { teamIds: [theirs, "gone", secret] })

    expect(await ask("ada")).toMatchObject({ body: { teamIds: [secret] } })
    expect(await records.listAudience({ id: shop, organizationId: "fabrikam" }, "eve")).toMatchObject([
      { id: theirs, hasProject: false }
    ])
  })

  it("is only for admins", async () => {
    expect(await ask("bob", { name: "Mine" })).toEqual({
      status: 403,
      body: { message: "Only admins can change a project.", code: "notAllowed" }
    })
    expect(await ask("kim", { name: "Mine" })).toEqual(NO_PROJECT)
    expect(await ask("ada")).toMatchObject({ body: { name: "Shop" } })
    expect(changed).toEqual([])
  })

  it("refuses an empty name, and changes nothing with a folder", async () => {
    expect(await ask("ada", { name: " " })).toMatchObject({ status: 400 })
    expect(await ask("ada", { name: "Web shop", folder: "apps/web" })).toEqual({
      status: 501,
      body: { message: "Changing the folder isn’t available yet", feature: "projectFolder" }
    })
    expect(await ask("ada")).toMatchObject({ body: { name: "Shop", folder: "apps/shop" } })
  })
})

it("says so when the database doesn't answer", async () => {
  const report = vi.spyOn(console, "error").mockReturnValue()
  vi.spyOn(records, "findProject").mockRejectedValue(new Error("The database is gone."))

  expect(await ask("ada")).toMatchObject({ status: 503 })
  expect(report).toHaveBeenCalledOnce()
})

it("leaves every other address alone", async () => {
  const reviewer = { id: "ada", name: "ada", email: "ada@example.com", accounts: new Map() }

  expect(await details.answer(new Request(`${ORIGIN}/api/project`), reviewer, shop)).toBeNull()
})
