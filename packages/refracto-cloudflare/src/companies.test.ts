import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { WorkOS } from "@workos-inc/node"
import { createEmulator, type Emulator } from "@workos/emulate"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { companyRecords, type CompanyRecords } from "./companyRecords.ts"
import { connectWorkos } from "./connectWorkos.ts"
import { createCompany } from "./createCompany.ts"
import { createDashboard } from "./dashboard.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { image, picture, run } from "./fixtures/shopRun.ts"
import { hostedProjects } from "./hostedProjects.ts"
import { r2Binding } from "./r2Binding.ts"
import type { Role } from "./role.ts"
import { storybookSite, storybookFolder, START_PAGE } from "./storybookSite.ts"
import { workosMembers } from "./workosMembers.ts"

const ORIGIN = "https://refracto.example.com"
const STORYBOOK_RUN = "2026-01-07T12-00-00-000Z"
const FIVE_MINUTES = 5 * 60_000
const NO_PROJECT = { message: "There is no such project, or you can’t open it." }

let emulator: Emulator
let workos: WorkOS
let records: CompanyRecords
let people: Map<string, string>

/** The two companies, and their projects. Contoso's plans are only for its teams. */
let contoso: string
let fabrikam: string
let shop: string
let plans: string
let rival: string

let bucket: ReturnType<typeof memoryBucket>
let dashboard: ReturnType<typeof createDashboard>
let commits: string[]

const emailOf = (name: string) => `${name}@example.com`

async function addPerson(name: string): Promise<string> {
  const { id } = await workos.userManagement.createUser({ email: emailOf(name), emailVerified: true })
  people.set(name, id)

  return id
}

async function hire(name: string, company: string, roleSlug: Role | "member") {
  const { data } = await workos.organizations.listOrganizations()
  const organizationId = data.find(({ externalId }) => externalId === company)!.id
  await workos.userManagement.createOrganizationMembership({ organizationId, userId: await addPerson(name), roleSlug })
}

/** Both companies have a run of the same ID, because whoever uploads a run chooses its ID. */
async function addProject(organizationId: string, name: string, isOpenToEveryone = true): Promise<string> {
  const place = { host: "github", repositoryId: name, repository: `git/${name}`, folder: "" }
  const id = await records.addProject({ organizationId, name, ...place, isOpenToEveryone })
  const objects = projectObjects(r2Binding(bucket), { organization: organizationId, project: id! })
  await runsIn(objects).saveRun({ ...run, title: `A run of ${name}` })
  await runsIn(objects).saveRun({ ...run, id: STORYBOOK_RUN, title: `A run of ${name}` })
  await imagesIn(objects).write(image, picture)
  await objects.write(`${storybookFolder(STORYBOOK_RUN)}${START_PAGE}`, new TextEncoder().encode(name), {
    contentType: "text/html"
  })

  return id!
}

/** Stands in for a service where everyone may do everything, so only Refracto keeps the companies apart. */
const openHost: RepositoryHost = {
  name: "Forge",
  readAccess: async () => ({ canRead: true, canPush: true }),
  checkProof: async () => null,
  files: (_token, repository) => ({
    list: async () => [],
    read: async () => "",
    async commit() {
      commits.push(repository)

      return { isSaved: true }
    }
  })
}

/** Each has its own memory, as each of the computers that the Worker runs on. */
function openDashboard() {
  const objects = r2Binding(bucket)

  const projects = hostedProjects({
    objects,
    records,
    members: workosMembers(workos),
    hosts: new Map([["github", openHost]])
  })

  const site = storybookSite({
    objects,
    findProject: projects.findPlace,
    dashboardUrl: ORIGIN,
    siteUrl: "https://*.storybooks.example",
    secret: "a-long-random-text-that-is-only-for-this-test"
  })

  return createDashboard({
    assets: { fetch: async ({ url }) => new Response(`the file ${new URL(url).pathname}`) },
    signIn: {
      usesApp: false,
      ways: ["github"],
      start: async () => new Response("sign in", { status: 401 }),
      finish: async () => new Response("signed in"),
      async findSession({ headers }) {
        const name = headers.get("x-person")
        const token = headers.has("x-without-token") ? null : "token"

        return name
          ? { reviewer: { id: people.get(name)!, name, email: emailOf(name), token }, renewedCookie: null }
          : null
      }
    },
    findProject: async (id) => projects.findPages(id ?? shop, site)
  })
}

function ask(name: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set("x-person", name)

  return dashboard(new Request(`${ORIGIN}${path}`, { ...init, headers }))
}

const send = (name: string, path: string, method: string, body = {}) =>
  ask(name, path, {
    method,
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify(body)
  })

const open = async (name: string, project: string) =>
  (await ask(name, `/projects/${project}/api/runs/${run.id}`)).status

async function approve(name: string, project: string): Promise<number> {
  const verdicts = { "button--primary": { default: "approved" } }
  const path = `/projects/${project}/api/runs/${run.id}/review`

  return (await send(name, path, "POST", { verdicts, acceptedIssues: {}, note: "" })).status
}

beforeEach(async () => {
  const roles = ["admin", "reviewer", "viewer", "member"].map((slug) => ({ slug, name: slug }))
  emulator = await createEmulator({ port: 0, seed: { roles } })
  workos = connectWorkos({
    clientId: "client",
    apiKey: emulator.apiKey,
    server: { apiHostname: "localhost", port: Number(new URL(emulator.url).port), https: false }
  })
  records = companyRecords(await memoryDatabase())
  people = new Map()
  bucket = memoryBucket()
  commits = []

  contoso = await createCompany({ workos, records, name: "Contoso", founderId: await addPerson("ada") })
  fabrikam = await createCompany({ workos, records, name: "Fabrikam", founderId: await addPerson("eve") })
  await hire("bob", contoso, "reviewer")
  await hire("cleo", contoso, "viewer")
  await addPerson("kim")

  shop = await addProject(contoso, "shop")
  plans = await addProject(contoso, "plans", false)
  rival = await addProject(fabrikam, "rival")
  dashboard = openDashboard()
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await emulator.close()
})

describe("in their own company", () => {
  it("opens the projects that are open to everyone, and lets reviewers and admins approve", async () => {
    expect(await Promise.all(["ada", "bob", "cleo"].map((name) => open(name, shop)))).toEqual([200, 200, 200])
    expect(await approve("cleo", shop)).toBe(403)
    expect(commits).toEqual([])
    expect(await approve("bob", shop)).toBe(200)
    expect(commits).toEqual(["git/shop"])
  })

  it("shows a project of some teams only to them and to admins", async () => {
    expect(await Promise.all(["ada", "bob", "cleo"].map((name) => open(name, plans)))).toEqual([200, 404, 404])

    await records.addTeam({
      organizationId: contoso,
      name: "Plans",
      people: [people.get("bob")!, people.get("cleo")!],
      projects: [plans]
    })
    dashboard = openDashboard()

    expect(await Promise.all(["ada", "bob", "cleo"].map((name) => open(name, plans)))).toEqual([200, 200, 200])
    // A team decides who sees a project, and not what they may do there.
    expect(await approve("cleo", plans)).toBe(403)
    expect(await approve("bob", plans)).toBe(200)
  })

  it("asks someone who signed in without the repository's host to connect it", async () => {
    const answer = await ask("bob", `/projects/${shop}/api/runs`, { headers: { "x-without-token": "1" } })

    expect(answer.status).toBe(403)
    expect(await answer.json()).toEqual({
      message: "You signed in without Forge, so you can’t open the reviews of git/shop yet."
    })
  })
})

describe("in another company", () => {
  /** Everything that Eve can ask for in a project, as an admin of her own company. */
  const askForEverything = (project: string) =>
    Promise.all([
      ask("eve", `/projects/${project}/api/project`),
      ask("eve", `/projects/${project}/api/runs`),
      ask("eve", `/projects/${project}/api/runs/${run.id}`),
      ask("eve", `/projects/${project}/api/pictures/${image}`),
      ask("eve", `/projects/${project}/api/previews/${image}`),
      ask("eve", `/projects/${project}/api/components`),
      ask("eve", `/projects/${project}/api/accessibility`),
      ask("eve", `/projects/${project}/api/search?q=button`),
      ask("eve", `/projects/${project}/api/nothing`),
      send("eve", `/projects/${project}/api/runs/${run.id}/review`, "POST", { verdicts: {}, acceptedIssues: {} }),
      send("eve", `/projects/${project}/api/runs/${run.id}/review`, "DELETE"),
      send("eve", `/projects/${project}/api/runs/${run.id}/conversations`, "POST", { text: "Not yours" }),
      send("eve", `/projects/${project}/api/runs/${run.id}/flaky-stories`, "PUT", { storyIds: [], isFlaky: true })
    ])

  it.each(["shop", "plans", "nowhere"])("answers as if there was no such project: %s", async (name) => {
    const ids = new Map([
      ["shop", shop],
      ["plans", plans]
    ])

    const project = ids.get(name) ?? "nowhere"
    const answers = await askForEverything(project)

    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([404]))
    expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual(answers.map(() => NO_PROJECT))

    const storybook = await ask("eve", `/projects/${project}/storybooks/${STORYBOOK_RUN}/`)
    expect(storybook.status).toBe(404)
    expect(await storybook.text()).toBe(NO_PROJECT.message)
    expect(commits).toEqual([])
  })

  it("still has everything in its own project", async () => {
    const [project, runs, detail] = await askForEverything(rival)

    expect([project?.status, runs?.status]).toEqual([200, 200])
    expect(await detail?.json()).toMatchObject({ title: "A run of rival" })
    expect(await approve("eve", rival)).toBe(200)
    expect(commits).toEqual(["git/rival"])
  })

  it.each([
    (own: string, other: string) => `/projects/${own}/../${other}/api/runs/${run.id}`,
    (own: string, other: string) => `/projects/${own}/api/../../${other}/api/runs/${run.id}`,
    (own: string, other: string) => `/projects/${own}/api/runs/..%2F..%2F..%2F${other}%2Fruns%2F${run.id}`,
    (own: string, other: string) => `/projects/${own}%2F..%2F${other}/api/runs/${run.id}`,
    (own: string, other: string) => `/projects/${own}/projects/${other}/api/runs/${run.id}`,
    (_own: string, other: string) => `//projects/${other}/api/runs/${run.id}`,
    (_own: string, other: string) => `/projects/${other.toUpperCase()}/api/runs/${run.id}`
  ])("gets nothing by a detour through its own project", async (toPath) => {
    const answer = await ask("eve", toPath(rival, shop))

    expect(await answer.text()).not.toContain("A run of shop")
  })

  it("can't open the project of old addresses either", async () => {
    expect((await ask("bob", `/api/runs/${run.id}`)).status).toBe(200)
    expect((await ask("eve", `/api/runs/${run.id}`)).status).toBe(404)
    expect((await ask("eve", `/storybooks/${STORYBOOK_RUN}/`)).status).toBe(404)
  })
})

describe("guests", () => {
  it("open the project that they were invited to, and nothing else", async () => {
    await records.inviteGuest(plans, emailOf("kim"), "viewer")

    expect(await open("kim", plans)).toBe(200)
    expect(await approve("kim", plans)).toBe(403)
    expect([await open("kim", shop), await open("kim", rival)]).toEqual([404, 404])

    await records.inviteGuest(plans, emailOf("kim"), "reviewer")
    expect(await approve("kim", plans)).toBe(200)
  })
})

describe("someone who loses their access", () => {
  it("can't approve from the first moment, and can't look after five minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    expect(await open("bob", shop)).toBe(200)
    expect(await open("cleo", shop)).toBe(200)

    await records.removePerson(contoso, { id: people.get("bob")!, email: emailOf("bob") })
    await records.removePerson(contoso, { id: people.get("cleo")!, email: emailOf("cleo") })

    expect(await approve("bob", shop)).toBe(404)
    // Someone who was just told no doesn't see more until the time is over.
    expect(await open("bob", shop)).toBe(404)

    vi.advanceTimersByTime(FIVE_MINUTES - 1000)
    expect(await open("cleo", shop)).toBe(200)
    vi.advanceTimersByTime(1000)
    expect(await open("cleo", shop)).toBe(404)
  })

  it("is out when their company takes them out at WorkOS", async () => {
    const { data } = await workos.userManagement.listOrganizationMemberships({ userId: people.get("bob")! })
    await workos.userManagement.deleteOrganizationMembership(data[0]!.id)

    expect(await open("bob", shop)).toBe(404)
  })
})

it("shows nothing while WorkOS isn't answering, and works again after that", async () => {
  const report = vi.spyOn(console, "error").mockReturnValue()
  const silence = vi.spyOn(workos.userManagement, "listOrganizationMemberships").mockRejectedValue(new Error("down"))

  expect(await open("bob", shop)).toBe(503)
  expect(await approve("bob", shop)).toBe(503)
  expect(report).toHaveBeenCalled()

  silence.mockRestore()
  expect(await open("bob", shop)).toBe(200)
})

it("shows nothing while the database isn't answering", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  vi.spyOn(records, "findProject").mockRejectedValue(new Error("down"))
  const storybook = await ask("bob", `/projects/${shop}/storybooks/${STORYBOOK_RUN}/`)
  const drawing = await dashboard(new Request(`${ORIGIN}/projects/${shop}/comment/pictures/${image}.svg`))

  expect(await open("bob", shop)).toBe(503)
  expect(drawing.status).toBe(503)
  expect(storybook.status).toBe(503)
  expect(await storybook.text()).toBe("Refracto isn’t working right now. Try again in a minute.")
})

it("lets people with a role that Refracto doesn't know only look", async () => {
  await hire("dan", contoso, "member")

  expect(await open("dan", shop)).toBe(200)
  expect(await approve("dan", shop)).toBe(403)
})

it("shows the pictures and signs of a pull request's comment under the project's address", async () => {
  const sign = await dashboard(new Request(`${ORIGIN}/projects/${shop}/comment/logo.svg`))
  const drawing = await dashboard(new Request(`${ORIGIN}/projects/${shop}/comment/pictures/${"0".repeat(64)}.svg`))

  expect(await sign.text()).toBe("the file /comment/logo.svg")
  expect(drawing.status).toBe(404)
  expect(
    (await dashboard(new Request(`${ORIGIN}/projects/${shop}/comment/cards/97b93b9/passed-0-329.svg`))).status
  ).toBe(200)
})

describe("setting up a company", () => {
  it("makes the founder its first admin", async () => {
    const id = await createCompany({ workos, records, name: "Tailwind", founderId: people.get("kim")! })
    const kite = await addProject(id, "kite", false)

    expect(await open("kim", kite)).toBe(200)
    expect(await open("ada", kite)).toBe(404)
  })

  it("leaves nothing behind when it fails", async () => {
    vi.spyOn(records, "addOrganization").mockRejectedValue(new Error("The database isn't answering"))
    const founderId = people.get("kim")!

    await expect(createCompany({ workos, records, name: "Tailwind", founderId })).rejects.toThrow("isn't answering")
    expect((await workos.organizations.listOrganizations()).data.map(({ name }) => name)).not.toContain("Tailwind")
  })
})
