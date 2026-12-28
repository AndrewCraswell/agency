import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { listOrganizations } from "./listOrganizations.ts"
import { organizationRecords, type OrganizationRecords, type D1Database } from "./organizationRecords.ts"
import type { Role } from "./role.ts"

const ADA = { id: "user_ada", email: "ada@contoso.example" }
const BOB = { id: "user_bob", email: "bob@contoso.example" }
const KIM = { id: "user_kim", email: "Kim@agency.example" }

let database: D1Database
let records: OrganizationRecords

/** Contoso's projects, by their name. "Plans" is only for its teams. */
let ids: Record<"cart" | "checkout" | "plans" | "website", string>
let payments: string
let web: string

beforeEach(async () => {
  database = await memoryDatabase()
  records = organizationRecords(database)
  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
  await records.addOrganization({ id: "fabrikam", workosId: "org_fabrikam", name: "Fabrikam" })

  ids = {
    website: await addProject("contoso", "website", "web"),
    checkout: await addProject("contoso", "Checkout", "shop"),
    cart: await addProject("contoso", "cart", "shop"),
    plans: await addProject("contoso", "Plans", "plans", false)
  }

  payments = await addTeam("Payments", [ids.cart, ids.checkout, ids.plans], [BOB.id])
  web = await addTeam("Web", [ids.website, ids.checkout], [ADA.id])
})

const addProject = async (organizationId: string, name: string, repository: string, isOpenToEveryone = true) =>
  (await records.addProject({
    organizationId,
    name,
    host: "github.com",
    repositoryId: repository,
    repository: `${organizationId}/${repository}`,
    folder: `apps/${name}`,
    isOpenToEveryone
  }))!

const addTeam = (name: string, projects: readonly string[], people: readonly string[] = []) =>
  records.addTeam({ organizationId: "contoso", name, projects, people })

const list = (person: typeof ADA, roles: Record<string, Role>) =>
  listOrganizations({ person, records, members: { listRoles: async () => new Map(Object.entries(roles)) } })

const namesOf = async (person: typeof ADA, roles: Record<string, Role>) =>
  (await list(person, roles)).map(({ name, projects, teams }) => ({
    name,
    projects: projects.map((project) => project.name),
    teams: teams.map((team) => team.name)
  }))

it("lists an organization's projects with their teams, by name", async () => {
  expect(await list(ADA, { org_contoso: "reviewer" })).toEqual([
    {
      id: "contoso",
      name: "Contoso",
      role: "reviewer",
      teams: [
        { id: payments, name: "Payments", position: expect.any(Number), isMine: false, people: [] },
        { id: web, name: "Web", position: expect.any(Number), isMine: true, people: [] }
      ],
      projects: [
        {
          id: ids.cart,
          name: "cart",
          host: "github.com",
          repositoryId: "shop",
          repository: "contoso/shop",
          folder: "apps/cart",
          role: "reviewer",
          canSetUp: true,
          state: null,
          teamIds: [payments]
        },
        {
          id: ids.checkout,
          name: "Checkout",
          host: "github.com",
          repositoryId: "shop",
          repository: "contoso/shop",
          folder: "apps/Checkout",
          role: "reviewer",
          canSetUp: true,
          state: null,
          teamIds: [payments, web]
        },
        {
          id: ids.website,
          name: "website",
          host: "github.com",
          repositoryId: "web",
          repository: "contoso/web",
          folder: "apps/website",
          role: "reviewer",
          canSetUp: true,
          state: null,
          teamIds: [web]
        }
      ]
    }
  ])
})

it("shows the first three people of a team by name, and only those who have a name", async () => {
  const team = await addTeam(
    "Search",
    [ids.cart],
    ["zoe", "ian", "nameless", "Bea", "amy"].map((name) => `user_${name}`)
  )

  await Promise.all(
    ["zoe", "ian", "Bea", "amy", "outsider"].map((name) => records.savePerson({ id: `user_${name}`, name }))
  )

  await records.savePerson({ id: "user_ian", name: "Aaron" })

  const facesOf = async () =>
    (await list(ADA, { org_contoso: "viewer" }))[0]!.teams.find(({ id }) => id === team)!.people.map(({ name }) => name)

  expect(await facesOf()).toEqual(["Aaron", "amy", "Bea"])

  await records.removePerson("contoso", { id: "user_amy", email: "amy@contoso.example" })
  expect(await facesOf()).toEqual(["Aaron", "Bea", "zoe"])
})

it("keeps a team's position when another one is added or can't be seen", async () => {
  await addTeam("Secret merger", [ids.plans])
  const search = await addTeam("A new team", [ids.cart])

  const positionsFor = async (role: Role) =>
    Object.fromEntries((await list(ADA, { org_contoso: role }))[0]!.teams.map(({ id, position }) => [id, position]))

  const ofAdmin = await positionsFor("admin")
  const ofViewer = await positionsFor("viewer")

  expect(new Set(Object.values(ofAdmin)).size).toBe(4)
  expect(ofViewer).toEqual({ [payments]: ofAdmin[payments], [web]: ofAdmin[web], [search]: ofAdmin[search] })
})

it("needs one trip to the database, however many organizations there are", async () => {
  const batch = vi.spyOn(database, "batch")
  const roles = Object.fromEntries(Array.from({ length: 150 }, (_, index) => [`org_${index}`, "viewer" as const]))

  expect(await namesOf(ADA, { ...roles, org_contoso: "viewer", org_fabrikam: "admin" })).toEqual([
    { name: "Contoso", projects: ["cart", "Checkout", "website"], teams: ["Payments", "Web"] },
    { name: "Fabrikam", projects: [], teams: [] }
  ])

  expect(batch).toHaveBeenCalledOnce()
})

describe("a project that is only for some teams", () => {
  it("is there for them and for admins", async () => {
    const [ofBob] = await list(BOB, { org_contoso: "viewer" })
    const [ofAdmin] = await list(ADA, { org_contoso: "admin" })

    expect(ofBob!.projects.find(({ id }) => id === ids.plans)).toMatchObject({ role: "viewer", teamIds: [payments] })
    expect(ofAdmin!.projects.find(({ id }) => id === ids.plans)).toMatchObject({ role: "admin", teamIds: [payments] })
    expect(ofBob!.teams[0]).toMatchObject({ name: "Payments", isMine: true })
  })

  it("doesn't show the name of its team to anyone else", async () => {
    await addTeam("Secret merger", [ids.plans], [BOB.id])

    expect(await namesOf(ADA, { org_contoso: "viewer" })).toMatchObject([{ teams: ["Payments", "Web"] }])
    expect(await namesOf(BOB, { org_contoso: "viewer" })).toMatchObject([
      { projects: ["cart", "Checkout", "Plans", "website"], teams: ["Payments", "Secret merger", "Web"] }
    ])
  })
})

it("shows everything to a team with all projects, but doesn't list that team", async () => {
  await records.addTeam({ organizationId: "contoso", name: "Design system", hasAllProjects: true, people: [ADA.id] })

  expect(await namesOf(ADA, { org_contoso: "viewer" })).toEqual([
    { name: "Contoso", projects: ["cart", "Checkout", "Plans", "website"], teams: ["Payments", "Web"] }
  ])
})

it("shows guests their projects only, and no teams", async () => {
  await records.inviteGuest(ids.plans, KIM.email, "reviewer")
  await addProject("fabrikam", "Bank", "bank")

  expect(await list(KIM, {})).toEqual([
    {
      id: "contoso",
      name: "Contoso",
      role: null,
      teams: [],
      projects: [
        {
          id: ids.plans,
          name: "Plans",
          host: "github.com",
          repositoryId: "plans",
          repository: "contoso/plans",
          folder: "apps/Plans",
          role: "reviewer",
          canSetUp: false,
          state: null,
          teamIds: []
        }
      ]
    }
  ])
})

it("shows nothing of an organization to someone from another one, or whom an admin removed", async () => {
  const bank = await addProject("fabrikam", "Bank", "bank")
  await records.removePerson("contoso", ADA)

  expect(await namesOf(ADA, { org_contoso: "admin", org_fabrikam: "viewer" })).toEqual([
    { name: "Fabrikam", projects: ["Bank"], teams: [] }
  ])

  await records.removePerson("fabrikam", ADA)
  expect(await list(ADA, { org_contoso: "admin", org_fabrikam: "viewer" })).toEqual([])

  await records.inviteGuest(bank, ADA.email, "viewer")
  expect(await namesOf(ADA, { org_fabrikam: "admin" })).toEqual([{ name: "Fabrikam", projects: ["Bank"], teams: [] }])
})
