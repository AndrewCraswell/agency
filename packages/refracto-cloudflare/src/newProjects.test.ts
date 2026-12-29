import { ExpiredConnectionError } from "@better-apps/refracto/contracts/expiredConnection"
import type { RepositoryAccess } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import type { NewProject } from "@better-apps/refracto/review/source"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { accountAt } from "./fixtures/accounts.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import { newProjects, type NewProjects } from "./newProjects.ts"
import { organizationRecords, type OrganizationRecords } from "./organizationRecords.ts"
import type { Role } from "./role.ts"

const ADDRESS = "https://refracto.example.com"
const ADD_ACCOUNT = "https://forge.example/apps/refracto/installations/new"
const SHOP_FILES = "repositories/contoso%2Fshop"

const FILES = {
  "apps/shop/.storybook/main.ts": 'export default { stories: ["../src/**/*.stories.tsx"] }',
  "apps/shop/src/Button.stories.tsx": "",
  "apps/blog/.storybook/main.ts": 'export default { stories: ["../src/**/*.stories.tsx"] }',
  "docs/guide.md": ""
}

const ACCOUNT = { id: "7", name: "contoso", pictureUrl: "", settingsUrl: "https://forge.example/settings/7" }

const REPOSITORY = {
  id: "shop",
  path: "contoso/shop",
  url: "https://forge.example/contoso/shop",
  changedAt: null,
  canPush: true
}

let records: OrganizationRecords
let roles: Map<string, Role>
let access: RepositoryAccess
let repositories: RepositoryList
let pages: NewProjects
let checkout: string
let design: string

beforeEach(async () => {
  records = organizationRecords(await memoryDatabase())
  roles = new Map([["org_contoso", "reviewer"]])
  access = { canRead: true, canPush: true, isPrivate: true }
  repositories = repositoriesWith(FILES, {
    listAccounts: async () => [ACCOUNT],
    listRepositories: async (accountId) => (accountId === ACCOUNT.id ? [REPOSITORY] : [])
  })

  pages = newProjects({
    host: {
      name: "Forge",
      address: "forge.example",
      readAccess: async () => access,
      repositories: () => repositories
    },
    addAccountUrl: ADD_ACCOUNT,
    members: { listRoles: async () => roles },
    records
  })

  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
  await records.addOrganization({ id: "fabrikam", workosId: "org_fabrikam", name: "Fabrikam" })
  checkout = await records.addTeam({ organizationId: "contoso", name: "Checkout", people: ["bob"] })
  design = await records.addTeam({ organizationId: "contoso", name: "Design" })
})

afterEach(() => void vi.restoreAllMocks())

const PERSON = { id: "bob", name: "Bob", email: "bob@example.com" }

async function send(path: string, init: RequestInit = {}, accounts = accountAt("forge.example", "@bob", "bob")) {
  const answer = await pages.answer(new Request(`${ADDRESS}/api/${path}`, init), { ...PERSON, accounts }, null)

  return answer && { status: answer.status, body: await answer.json() }
}

/** Without a connected account. */
const sendAlone = (path: string) => send(path, {}, new Map())

const NEW: NewProject = {
  organizationId: "contoso",
  repository: "contoso/shop",
  folder: "apps/shop",
  name: " Shop ",
  teamIds: [],
  isOpenToEveryone: true
}

const create = (change: Partial<NewProject> = {}) =>
  send("projects", { method: "POST", body: JSON.stringify({ ...NEW, ...change }) })

describe("what someone can choose from", () => {
  it("is their organizations with their own teams, and the accounts that let Refracto in", async () => {
    expect(await send("new-project")).toEqual({
      status: 200,
      body: {
        organizations: [
          { id: "contoso", name: "Contoso", canCreate: true, teams: [{ id: checkout, name: "Checkout", isMine: true }] }
        ],
        isConnected: true,
        accounts: [{ ...ACCOUNT, isWaiting: false }],
        addAccountUrl: ADD_ACCOUNT
      }
    })
  })

  it("has every team for an admin", async () => {
    roles.set("org_contoso", "admin")

    expect(await send("new-project")).toMatchObject({
      body: {
        organizations: [
          {
            teams: [
              { id: checkout, isMine: true },
              { id: design, isMine: false }
            ]
          }
        ]
      }
    })
  })

  it("asks nobody for repositories when they can only look", async () => {
    roles.set("org_contoso", "viewer")
    repositories = repositoriesWith({}, { listAccounts: () => Promise.reject(new Error("Nobody may ask.")) })

    expect(await send("new-project")).toMatchObject({ status: 200, body: { organizations: [{ canCreate: false }] } })
  })

  it("leaves out an organization that removed them", async () => {
    await records.removePerson("contoso", PERSON)

    expect(await send("new-project")).toMatchObject({ status: 200, body: { organizations: [] } })
  })

  it("has no accounts until they connect theirs, or connect it again", async () => {
    const nothing = { status: 200, body: { isConnected: false, accounts: [] } }

    expect(await sendAlone("new-project")).toMatchObject(nothing)
    expect(await send("new-project", {}, accountAt("forge.example", "@bob", null))).toMatchObject(nothing)

    repositories = repositoriesWith({}, { listAccounts: () => Promise.reject(new ExpiredConnectionError("401")) })
    expect(await send("new-project")).toMatchObject(nothing)
  })

  it("says so when the service doesn't answer", async () => {
    const report = vi.spyOn(console, "error").mockReturnValue()
    repositories = repositoriesWith({}, { listAccounts: () => Promise.reject(new Error("down")) })

    expect(await send("new-project")).toEqual({
      status: 503,
      body: { message: "Forge isn’t answering right now. Try again in a minute.", code: "notAnswering" }
    })
    expect(report).toHaveBeenCalled()
  })

  it("lists an account's repositories", async () => {
    expect(await send("accounts/7/repositories")).toEqual({ status: 200, body: [REPOSITORY] })
    expect(await sendAlone("accounts/7/repositories")).toMatchObject({ status: 403, body: { reason: "notConnected" } })
  })
})

describe("the Storybooks of a repository", () => {
  const addShop = (isOpenToEveryone: boolean) =>
    records.addProject({
      organizationId: "contoso",
      name: "Shop",
      host: "forge.example",
      repositoryId: "shop",
      repository: "contoso/shop",
      folder: "apps/shop",
      isOpenToEveryone
    })

  it("come with the project that already shows one", async () => {
    const id = await addShop(true)

    expect(await send(`${SHOP_FILES}/storybooks`)).toMatchObject({
      status: 200,
      body: [
        { folder: "apps/blog", name: "Blog", storyFiles: 0, project: null },
        { folder: "apps/shop", name: "Shop", storyFiles: 1, project: { id, name: "Shop", isOpen: false } }
      ]
    })
  })

  it("come with their project after the repository got another name, but not with one of its old name's new owner", async () => {
    const id = await addShop(true)
    const before = repositories
    repositories = { ...before, findPlace: async (path) => ({ ...(await before.findPlace(path)), id: "shop" }) }

    expect(await send("repositories/contoso%2Fstore/storybooks")).toMatchObject({
      body: [{ project: null }, { folder: "apps/shop", project: { id } }]
    })

    repositories = { ...before, findPlace: async (path) => ({ ...(await before.findPlace(path)), id: "another" }) }
    expect(await send(`${SHOP_FILES}/storybooks`)).toMatchObject({ body: [{ project: null }, { project: null }] })
  })

  it("don't tell about a project that they can't open", async () => {
    await addShop(false)

    expect(await send(`${SHOP_FILES}/storybooks`)).toMatchObject({ body: [{ project: null }, { project: null }] })
  })

  it("can also be found by folder, without reading everything for each one", async () => {
    const list = vi.fn<() => Promise<string[]>>(async () => Object.keys(FILES))
    const files = repositories.openFiles("contoso/shop")
    repositories = { ...repositories, openFiles: () => ({ ...files, list }) }

    expect(await send(`${SHOP_FILES}/folders`)).toMatchObject({ body: [{ path: "apps" }, { path: "docs" }] })
    expect(await send(`${SHOP_FILES}/folders?parent=apps`)).toEqual({
      status: 200,
      body: [
        { path: "apps/blog", name: "blog", hasFolders: true, hasStorybook: true },
        { path: "apps/shop", name: "shop", hasFolders: true, hasStorybook: true }
      ]
    })
    expect(list).toHaveBeenCalledOnce()

    // Someone who looks for Storybooks again has probably just added one.
    await send(`${SHOP_FILES}/storybooks`)
    expect(list).toHaveBeenCalledTimes(2)
  })

  it.each(["folders", "storybooks"])("are only for people who can open it (%s)", async (part) => {
    await send(`${SHOP_FILES}/folders`)
    access = { canRead: false, canPush: false, isPrivate: false }

    expect(await send(`${SHOP_FILES}/${part}`)).toEqual({
      status: 403,
      body: { message: "Your Forge account can’t open contoso/shop.", code: "notAllowed" }
    })
  })

  it.each(["..%2Fuser", "contoso%2F..", "contoso", "a%2Fb%2Fc"])("aren't at %s", async (path) => {
    expect(await send(`repositories/${path}/storybooks`)).toBeNull()
  })
})

describe("creating a project", () => {
  it("saves it with its teams, and with the repository's ID", async () => {
    const created = await create({ teamIds: [checkout], isOpenToEveryone: false })
    const { projectId } = created!.body

    expect(created).toEqual({ status: 200, body: { projectId: expect.stringMatching(/^[a-z\d]{20}$/) } })
    expect(await records.findProject(projectId)).toMatchObject({
      organizationId: "contoso",
      name: "Shop",
      host: "forge.example",
      repositoryId: "shop",
      repository: "contoso/shop",
      folder: "apps/shop",
      isOpenToEveryone: false
    })
    expect(await records.findGrants(projectId, PERSON)).toMatchObject({ isInAudience: true })
  })

  it("takes each folder of a repository only once, whichever organization asks", async () => {
    roles.set("org_fabrikam", "admin")
    await create()

    expect(await create({ organizationId: "fabrikam" })).toEqual({
      status: 409,
      body: { message: "This folder is already a project. It may be one that you can’t open.", code: "conflict" }
    })
    expect((await create({ folder: "apps/blog" }))?.status).toBe(200)
  })

  it("needs a role in the organization that can create projects", async () => {
    expect((await create({ organizationId: "fabrikam" }))?.status).toBe(403)

    roles.set("org_contoso", "viewer")
    expect(await create()).toEqual({
      status: 403,
      body: { message: "You can’t create projects in this organization.", code: "notAllowed" }
    })
  })

  it("needs write access to the repository", async () => {
    access = { ...access, canPush: false }

    expect(await create()).toEqual({
      status: 403,
      body: { message: "You need write access to contoso/shop to create a project.", code: "notAllowed" }
    })
  })

  it("needs it for the very repository that is saved, when the name leads to another one in between", async () => {
    const before = repositories
    repositories = {
      ...before,
      findPlace: async (path) => ({ ...(await before.findPlace(path)), id: "another", canPush: false })
    }

    expect((await create())?.status).toBe(403)
    repositories = before
    expect((await create())?.status).toBe(200)
  })

  it("doesn't tell which project has the folder, when they can't open it", async () => {
    await records.addProject({
      organizationId: "contoso",
      name: "Secret",
      host: "forge.example",
      repositoryId: "shop",
      repository: "contoso/shop",
      folder: "apps/shop",
      isOpenToEveryone: false
    })
    const answer = await create()

    expect(answer?.status).toBe(409)
    expect(JSON.stringify(answer?.body)).not.toMatch(/Secret|organization/)
  })

  it("only takes teams that they can choose", async () => {
    expect((await create({ teamIds: [checkout, design] }))?.status).toBe(400)

    roles.set("org_contoso", "admin")
    expect((await create({ teamIds: [checkout, design] }))?.status).toBe(200)
  })

  it.each([
    { folder: "../shop" },
    { folder: "apps/shop/" },
    { folder: "/apps" },
    { folder: "./apps" },
    { repository: "../user" },
    { repository: "contoso" },
    { name: "  " },
    { isOpenToEveryone: false }
  ])("refuses %o", async (change) => {
    expect(await create(change)).toEqual({
      status: 400,
      body: { message: "Refracto doesn’t understand this project.", code: "invalidRequest" }
    })
  })
})

it("says so while the database isn't answering", async () => {
  const report = vi.spyOn(console, "error").mockReturnValue()
  vi.spyOn(records, "findEmployers").mockRejectedValue(new Error("down"))

  expect(await create()).toMatchObject({ status: 503 })
  expect(report).toHaveBeenCalled()
})

it("leaves every other address to the rest of the dashboard", async () => {
  expect(await send("projects")).toBeNull()
  expect(await send("new-project", { method: "POST" })).toBeNull()
  expect(await send("runs")).toBeNull()
})
