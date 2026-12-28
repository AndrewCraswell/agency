import { beforeEach, describe, expect, it } from "vite-plus/test"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords, createId, type OrganizationRecords, type D1Database } from "./organizationRecords.ts"

const ADA = { id: "user_ada", email: "ada@contoso.example" }
const PLACE = { host: "github.com", repositoryId: "1", repository: "contoso/shop", folder: "apps/shop" }
const NOBODY = { isRemoved: false, isInvited: false, isOpenToEveryone: false, isInAudience: false, guestRole: null }
const THEIR_TEAM = { ...NOBODY, isInAudience: true }
const EVERYONE = { ...THEIR_TEAM, isOpenToEveryone: true }

let database: D1Database
let records: OrganizationRecords

/** Every test starts with two organizations, each with one project. */
beforeEach(async () => {
  database = await memoryDatabase()
  records = organizationRecords(database)
  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
  await records.addOrganization({ id: "fabrikam", workosId: "org_fabrikam", name: "Fabrikam" })
})

const addShop = (changes = {}) =>
  records.addProject({ organizationId: "contoso", name: "Shop", ...PLACE, ...changes }).then((id) => id!)

it("finds a project with the organization that it belongs to", async () => {
  const id = await addShop()

  expect(id).toMatch(/^[a-z\d]{20}$/)
  expect(await records.findProject(id)).toEqual({
    id,
    organizationId: "contoso",
    organizationName: "Contoso",
    workosOrganizationId: "org_contoso",
    name: "Shop",
    ...PLACE,
    isOpenToEveryone: true
  })
  expect(await records.findProject("nowhere")).toBeNull()
  expect(await records.findGrants("nowhere", ADA)).toBeNull()
})

it("lets a folder of a repository belong to one project only, whichever organization asks", async () => {
  await addShop()

  expect(await addShop({ organizationId: "fabrikam", repository: "contoso/renamed" })).toBeNull()
  expect(await addShop({ organizationId: "fabrikam", folder: "apps/other" })).not.toBeNull()
})

it("adds a project with teams of its own organization only", async () => {
  const own = await records.addTeam({ organizationId: "contoso", name: "Shop", people: [ADA.id] })
  const theirs = await records.addTeam({ organizationId: "fabrikam", name: "Shop", people: ["user_eve"] })
  const project = { organizationId: "contoso", name: "Shop", ...PLACE, isOpenToEveryone: false }
  const id = (await records.addProject(project, [own, theirs, "gone"]))!

  expect(await records.findGrants(id, ADA)).toEqual(THEIR_TEAM)
  expect(await records.findGrants(id, { id: "user_eve", email: "eve@example.com" })).toEqual(NOBODY)
  // The project that is there already keeps its teams.
  expect(await records.addProject(project, [])).toBeNull()
  expect(await records.findGrants(id, ADA)).toEqual(THEIR_TEAM)
})

/** A Storybook's address only names the project, so two organizations with the same ID could open each other's. */
it("has every project's ID only once in all organizations", async () => {
  const id = await addShop()
  const takeId = database.prepare("update projects set id = ? where organization_id = 'fabrikam'").bind(id)
  const theirs = await addShop({ organizationId: "fabrikam", folder: "apps/other" })

  await expect(takeId.run()).rejects.toThrow("UNIQUE constraint failed: projects.id")
  expect(await records.findProject(theirs)).toMatchObject({ organizationId: "fabrikam" })
  expect(await records.findProject(id)).toMatchObject({ organizationId: "contoso" })
})

it("makes an ID that fits into the name of a host, and never the same twice", () => {
  const ids = Array.from({ length: 1000 }, createId)

  expect(new Set(ids).size).toBe(1000)
  expect(ids.every((id) => /^[a-z\d]{20}$/.test(id))).toBe(true)
})

it("deletes a project with everything about it, and nothing else", async () => {
  const [id, other] = [await addShop({ isOpenToEveryone: false }), await addShop({ folder: "apps/other" })]
  const team = { organizationId: "contoso", name: "Shop", people: [ADA.id], projects: [id, other] }
  await records.addTeam(team)
  await records.inviteGuest(id, "guest@example.com", "viewer")
  await records.saveState(id, { newestRun: null, waiting: null, storyCount: null, pictures: [], runs: "" })
  await records.deleteProject(id)

  expect(await records.findProject(id)).toBeNull()
  expect(await records.findState(id)).toBeNull()
  expect(await records.findProject(other)).toMatchObject({ id: other })
  expect((await records.findOrganizations(ADA, ["org_contoso"])).teamProjects).toMatchObject([{ projectId: other }])
  // Someone can start again with the same folder, and the old invitation doesn't count there.
  const again = await addShop({ isOpenToEveryone: false })

  expect(await records.findGrants(again, { id: "user_guest", email: "guest@example.com" })).toEqual(NOBODY)
})

describe("the files of a deleted project", () => {
  const inAMinute = () => new Date(Date.now() + 60_000)

  it("wait for one person at a time, until they are gone", async () => {
    const [id, kept] = [await addShop(), await addShop({ folder: "apps/other" })]

    expect(await records.takeDeleted(inAMinute())).toBeNull()

    await records.deleteProject(id)

    expect(await records.takeDeleted(inAMinute())).toEqual({ id, organizationId: "contoso" })
    expect(await records.takeDeleted(inAMinute())).toBeNull()

    await records.checkDeletedAgain(id, new Date())

    expect(await records.takeDeleted(inAMinute())).toMatchObject({ id })
    expect(await records.findProject(kept)).not.toBeNull()
  })

  it("stay when someone adds the project again with its old ID", async () => {
    const id = await addShop()
    await records.deleteProject(id)
    const again = await addShop()
    await database.prepare("update projects set id = ? where id = ?").bind(id, again).run()

    expect(await records.takeDeleted(inAMinute())).toBeNull()

    await records.deleteProject(id)

    expect(await records.takeDeleted(inAMinute())).toMatchObject({ id })
  })
})

describe("teams", () => {
  it("open a project that isn't open to everyone", async () => {
    const [id, other] = [await addShop({ isOpenToEveryone: false }), await addShop({ folder: "apps/other" })]

    expect(await records.findGrants(id, ADA)).toEqual(NOBODY)

    await records.addTeam({ organizationId: "contoso", name: "Checkout", people: [ADA.id], projects: [other] })

    expect(await records.findGrants(id, ADA)).toEqual(NOBODY)

    const team = await records.addTeam({ organizationId: "contoso", name: "Shop", people: [ADA.id], projects: [id] })

    expect(await records.findGrants(id, ADA)).toEqual(THEIR_TEAM)
    expect(await records.findGrants(id, { ...ADA, id: "user_bob" })).toEqual(NOBODY)

    await records.deleteTeam("fabrikam", team)

    expect(await records.findGrants(id, ADA)).toEqual(THEIR_TEAM)

    await records.deleteTeam("contoso", team)

    expect(await records.findGrants(id, ADA)).toEqual(NOBODY)
  })

  it("can have all projects of their organization, later ones too, but none of another organization", async () => {
    await records.addTeam({ organizationId: "contoso", name: "Design", hasAllProjects: true, people: [ADA.id] })
    const id = await addShop({ isOpenToEveryone: false })
    const theirs = await addShop({ organizationId: "fabrikam", folder: "", isOpenToEveryone: false })

    expect(await records.findGrants(id, ADA)).toEqual(THEIR_TEAM)
    expect(await records.findGrants(theirs, ADA)).toEqual(NOBODY)
  })

  it("never gets the project of another organization", async () => {
    const theirs = await addShop({ organizationId: "fabrikam", isOpenToEveryone: false })
    const team = { organizationId: "contoso", name: "Thieves", people: [ADA.id], projects: [theirs] }

    const thieves = await records.addTeam(team)
    await records.addTeamProjects("contoso", thieves, [theirs])
    expect(await records.findGrants(theirs, ADA)).toEqual(NOBODY)
  })

  it("stays as it is when another organization tries to change it", async () => {
    const id = await addShop({ isOpenToEveryone: false })
    const team = await records.addTeam({ organizationId: "contoso", name: "Shop", people: [ADA.id], projects: [id] })

    await records.renameTeam("fabrikam", team, "Ours")
    await records.addTeamPeople("fabrikam", team, ["user_eve"])
    await records.removeTeamPerson("fabrikam", team, ADA.id)
    await records.removeTeamProject("fabrikam", team, id)
    await records.deleteTeam("fabrikam", team, "everyone")

    expect(await records.listTeams("contoso", ADA.id)).toMatchObject([{ id: team, name: "Shop", userIds: [ADA.id] }])
    expect(await records.findGrants(id, ADA)).toEqual(THEIR_TEAM)
  })
})

describe("guests", () => {
  it("see the project that they were invited to, by any spelling of their address", async () => {
    const [id, other] = [await addShop(), await addShop({ folder: "apps/other" })]
    const guest = { id: "user_kim", email: "Kim@agency.example" }
    await records.inviteGuest(id, " kim@Agency.example", "viewer")

    expect(await records.findGrants(id, guest)).toMatchObject({ guestRole: "viewer" })
    expect(await records.findGrants(other, guest)).toMatchObject({ guestRole: null })

    await records.inviteGuest(id, guest.email, "reviewer")

    expect(await records.findGrants(id, guest)).toMatchObject({ guestRole: "reviewer" })
  })
})

describe("someone who was removed", () => {
  it("loses their teams and invitations in this organization, and no others", async () => {
    const id = await addShop({ isOpenToEveryone: false })
    const theirs = await addShop({ organizationId: "fabrikam", folder: "", isOpenToEveryone: false })
    await records.addTeam({ organizationId: "contoso", name: "Shop", people: [ADA.id], projects: [id] })
    await records.addTeam({ organizationId: "fabrikam", name: "Shop", people: [ADA.id], projects: [theirs] })
    await records.inviteGuest(id, ADA.email, "reviewer")
    await records.inviteGuest(theirs, ADA.email, "viewer")

    await records.removePerson("contoso", ADA)

    expect(await records.findGrants(id, ADA)).toEqual({ ...NOBODY, isRemoved: true })
    expect(await records.findGrants(theirs, ADA)).toEqual({ ...THEIR_TEAM, guestRole: "viewer" })
  })

  it("stays out with a new account or a new address, until someone invites them again", async () => {
    const id = await addShop()
    await records.removePerson("contoso", ADA)
    await records.removePerson("contoso", ADA)

    expect(await records.findGrants(id, { id: "user_new", email: "ADA@contoso.example" })).toMatchObject({
      isRemoved: true
    })
    expect(await records.findGrants(id, { id: ADA.id, email: "lovelace@contoso.example" })).toMatchObject({
      isRemoved: true
    })

    const emails = ["ADA@contoso.example", "bob@contoso.example"]
    expect(await records.findRemoved("contoso", emails)).toEqual(new Set(["ADA@contoso.example"]))
    expect(await records.findRemoved("fabrikam", emails)).toEqual(new Set())

    await records.readmitPerson("contoso", ADA.email)

    expect(await records.findGrants(id, ADA)).toEqual(EVERYONE)
    expect(await records.findRemoved("contoso", emails)).toEqual(new Set())
  })
})
