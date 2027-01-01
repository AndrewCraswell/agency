import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { RepositoryAccess, RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { createRunId } from "@better-apps/refracto/engine/runParts"
import type { OrganizationProjects, ProjectChange, ProjectSummary } from "@better-apps/refracto/review/model"
import { changeSlices } from "@better-apps/refracto/slicedRun"
import type { WorkOS } from "@workos-inc/node"
import { createEmulator, type Emulator } from "@workos/emulate"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { comments } from "./comments.ts"
import { connectWorkos } from "./connectWorkos.ts"
import { createOrganization } from "./createOrganization.ts"
import { createDashboard } from "./dashboard.ts"
import { deletedFiles } from "./deletedFiles.ts"
import { fingerprintWith } from "./fingerprint.ts"
import { accountAt } from "./fixtures/accounts.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import { image, picture, run } from "./fixtures/shopRun.ts"
import { hostedProjects } from "./hostedProjects.ts"
import { letInvitedSignIn } from "./invitationLink.ts"
import { listOrganizations } from "./listOrganizations.ts"
import { newOrganizations } from "./newOrganizations.ts"
import { newProjects } from "./newProjects.ts"
import { organizationPages } from "./organizationPages.ts"
import { organizationRecords, type D1Database, type OrganizationRecords } from "./organizationRecords.ts"
import { projectDetails } from "./projectDetails.ts"
import { projectLists } from "./projectLists.ts"
import { projectPeople } from "./projectPeople.ts"
import { projectSetups } from "./projectSetups.ts"
import { r2Binding } from "./r2Binding.ts"
import { reviewers } from "./reviewers.ts"
import type { Role } from "./role.ts"
import { runRows } from "./runRows.ts"
import { storybooksIn } from "./storybooksIn.ts"
import { storybookSite } from "./storybookSite.ts"
import { workosMembers } from "./workosMembers.ts"

const ORIGIN = "https://refracto.example.com"
const STORYBOOK_RUN = "2026-01-07T12-00-00-000Z"

/** When the project's other run started. */
const EARLIER = "2025-12-31T00:00:00.000Z"
const FIVE_MINUTES = 5 * 60_000
const DAY_MS = 24 * 60 * 60_000
const NO_PROJECT = { message: "There is no such project, or you can’t open it.", code: "notFound" }

let emulator: Emulator
let workos: WorkOS
let database: D1Database
let records: OrganizationRecords
let people: Map<string, string>

/** Everyone who hasn't connected an account. */
let unconnected: Set<string>

/** The two organizations, and their projects. Contoso's plans are only for its teams. */
let contoso: string
let fabrikam: string
let shop: string
let plans: string
let rival: string

let bucket: ReturnType<typeof memoryBucket>
let dashboard: ReturnType<typeof createDashboard>
let commits: string[]

/** What goes on after the answers. */
let later: Promise<void>[]

/** What someone may do in a repository, such as "bob at git/shop". Null means that the service isn't answering. */
let rights: Map<string, RepositoryAccess | "expired" | null>

/** Whether nobody can reach the service at all. */
let isForgeGone: boolean

/** Names that now belong to a repository of someone else. */
let takenOver: Set<string>

const emailOf = (name: string) => `${name}@example.com`

async function addPerson(name: string): Promise<string> {
  const { id } = await workos.userManagement.createUser({ email: emailOf(name), emailVerified: true })
  people.set(name, id)

  return id
}

async function hire(name: string, organization: string, roleSlug: Role | "auditor") {
  const { data } = await workos.organizations.listOrganizations()
  const organizationId = data.find(({ externalId }) => externalId === organization)!.id
  await workos.userManagement.createOrganizationMembership({ organizationId, userId: await addPerson(name), roleSlug })
}

/** Both organizations have a run of the same ID, because whoever uploads a run chooses its ID. */
async function addProject(organizationId: string, name: string, isOpenToEveryone = true): Promise<string> {
  const place = { host: "forge.example", repositoryId: name, repository: `git/${name}`, folder: "" }
  const id = await records.addProject({ organizationId, name, ...place, isOpenToEveryone })
  const objects = projectObjects(r2Binding(bucket), { organization: organizationId, project: id! })
  await runsIn(objects).saveRun({ ...run, title: `A run of ${name}` })
  await runsIn(objects).saveRun({
    ...run,
    id: STORYBOOK_RUN,
    title: `A run of ${name}`,
    branch: "another-branch",
    startedAt: EARLIER
  })
  await imagesIn(objects).write(image, picture)
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))

  try {
    await writeFile(path.join(directory, "index.html"), name)
    await storybooksIn(objects).save(STORYBOOK_RUN, directory)
  } finally {
    await rm(directory, { recursive: true })
  }

  return id!
}

const NO_ACCESS: RepositoryAccess = { canRead: false, canPush: false, isPrivate: false }
const CAN_PUSH: RepositoryAccess = { canRead: true, canPush: true, isPrivate: true }

/** Stands in for the service with the repositories. A person's token is their name, and it takes every commit. */
const forge: RepositoryHost = {
  name: "Forge",
  address: "forge.example",
  async readAccess(name, { path, id }) {
    if (isForgeGone) {
      throw new TypeError("fetch failed")
    }

    const answer = rights.get(`${name} at ${path}`)
    const isTheSame = !takenOver.has(path) && (id === undefined || path === `git/${id}`)

    return answer === undefined || !isTheSame ? NO_ACCESS : answer
  },
  checkProof: async () => null,
  files: (_token, repository) => ({
    list: async () => [],
    read: async (_commit, paths) => paths.map(() => null),
    findNewestCommit: async () => "abc",
    async commit() {
      commits.push(repository)

      return { isSaved: true, commit: `commit-${commits.length}` }
    }
  }),
  findPullRequests: async () => new Map(),
  proposals: () => ({ find: async () => null, open: async () => ({ kind: "branchRefused" }) }),
  workflowRuns: () => ({
    async findBranches() {
      const author = { name: emailOf("nora"), email: emailOf("nora") }

      return [
        { name: "feature/buttons", commit: "abc", title: "Bigger buttons", author, committedAt: EARLIER, isMain: false }
      ]
    },
    async start() {
      throw new Error("Nothing here starts a run.")
    },
    async startAgain() {
      throw new Error("Nothing here starts a run.")
    }
  }),
  repositories: () => repositoriesWith()
}

/** Each has its own memory, as each of the computers that the Worker runs on. */
function openDashboard() {
  const objects = r2Binding(bucket)

  const members = workosMembers(workos)
  const hosts = new Map([[forge.address, forge]])

  const projects = hostedProjects({
    hideAddress: fingerprintWith("only-for-this-test"),
    objects,
    records,
    members,
    hosts,
    findDomain: async () => null,
    comments: comments(database),
    reviewers: reviewers(database),
    rows: runRows(database),
    openPeople: projectPeople({ workos, records })
  })

  const cleanUp = deletedFiles({ objects, records })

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
      ways: ["github"],
      start: async () => new Response("sign in", { status: 401 }),
      finish: async () => new Response("signed in"),
      async findSession({ headers }) {
        const name = headers.get("x-person")
        const accounts = unconnected.has(name ?? "") ? new Map() : accountAt("forge.example", `@${name}`, name)

        return name
          ? { reviewer: { id: people.get(name)!, name, email: emailOf(name), accounts }, readHeaders: () => [] }
          : null
      }
    },
    findProject: async (id) => projects.findPages(id ?? shop, site),
    lists: projectLists({ members, records, checkRuns: (ids) => projects.checkRuns(ids, site), cleanUp }),
    newProjects: newProjects({ host: forge, addAccountUrl: "https://forge.example/new", members, records }),
    setups: projectSetups({
      address: ORIGIN,
      objects,
      records,
      members,
      hosts,
      async onDelete(id) {
        projects.forget(id)
        await cleanUp()
      }
    }),
    details: projectDetails({ records, members, hosts, onChange: projects.forget }),
    organizations: newOrganizations({ workos, records }),
    organization: organizationPages({ workos, records, members, settleRuns: () => Promise.resolve() })
  })
}

function ask(name: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set("x-person", name)

  return dashboard(new Request(`${ORIGIN}${path}`, { ...init, headers }), (work) => later.push(work))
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

/** Sends a review that approves nothing, and returns why it was refused. */
async function askWhyNot(name: string, project: string) {
  const answer = await send(name, `/projects/${project}/api/runs/${run.id}/review`, "POST", {
    verdicts: {},
    acceptedIssues: {}
  })

  return { status: answer.status, ...(await answer.json()) }
}

beforeEach(async () => {
  const roles = ["admin", "reviewer", "viewer", "auditor"].map((slug) => ({ slug, name: slug }))
  emulator = await createEmulator({ port: 0, seed: { roles } })
  workos = connectWorkos({
    clientId: "client",
    apiKey: emulator.apiKey,
    server: { apiHostname: "localhost", port: Number(new URL(emulator.url).port), https: false }
  })
  database = await memoryDatabase()
  records = organizationRecords(database)
  people = new Map()
  unconnected = new Set()
  takenOver = new Set()
  isForgeGone = false
  bucket = memoryBucket()
  commits = []
  later = []
  rights = new Map(
    [
      "ada at git/shop",
      "ada at git/plans",
      "bob at git/shop",
      "bob at git/plans",
      "cleo at git/shop",
      "eve at git/rival"
    ].map((who) => [who, CAN_PUSH])
  )

  contoso = await createOrganization({ workos, records, name: "Contoso", founderId: await addPerson("ada") })
  fabrikam = await createOrganization({ workos, records, name: "Fabrikam", founderId: await addPerson("eve") })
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

describe("in their own organization", () => {
  it("opens the projects that are open to everyone, and lets reviewers and admins approve", async () => {
    expect(await Promise.all(["ada", "bob", "cleo"].map((name) => open(name, shop)))).toEqual([200, 200, 200])
    expect(await approve("cleo", shop)).toBe(403)
    expect(commits).toEqual([])
    expect(await approve("bob", shop)).toBe(200)
    expect(commits).toEqual(["git/shop"])
  })

  it("lets a viewer search a run with draft decisions without granting approval rights", async () => {
    const search = (project: string) =>
      send("cleo", `/projects/${project}/api/runs/${run.id}/stories`, "POST", {
        text: "Button",
        count: 1,
        from: 0,
        approveAll: true
      })

    const result = await search(shop)
    expect(result.status).toBe(200)
    expect(await result.json()).toMatchObject({ stories: [{ id: "button--primary", verdict: "approved" }] })
    expect((await search(plans)).status).toBe(404)
    expect(await approve("cleo", shop)).toBe(403)
    expect(commits).toEqual([])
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

  it("shows everything to someone without a connected account, and asks for it when they approve", async () => {
    unconnected.add("bob")

    const answers = await Promise.all(
      ["project", "runs", `runs/${run.id}`, `pictures/${image}`, "components", "accessibility"].map((page) =>
        ask("bob", `/projects/${shop}/api/${page}`)
      )
    )

    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 200))
    expect(await askWhyNot("bob", shop)).toEqual({
      status: 403,
      message: "Connect your Forge account to review changes.",
      code: "notConnected",
      reason: "notConnected"
    })

    unconnected.delete("bob")
    expect(await approve("bob", shop)).toBe(200)
  })

  it("says what is in the way of an approval", async () => {
    expect(await askWhyNot("cleo", shop)).toMatchObject({ status: 403, reason: "viewer" })

    rights.set("bob at git/shop", { ...CAN_PUSH, canPush: false })
    expect(await askWhyNot("bob", shop)).toMatchObject({ status: 403, reason: "cannotPush" })

    rights.set("bob at git/shop", "expired")
    expect(await askWhyNot("bob", shop)).toMatchObject({ status: 403, reason: "connectionExpired" })

    rights.set("bob at git/shop", null)
    expect(await askWhyNot("bob", shop)).toEqual({
      status: 503,
      message: "Forge isn’t answering right now. Try again in a minute.",
      code: "notAnswering"
    })

    rights.set("bob at git/shop", CAN_PUSH)
    isForgeGone = true
    expect(await askWhyNot("bob", shop)).toEqual({
      status: 503,
      message: "Forge isn’t answering right now. Try again in a minute.",
      code: "notAnswering"
    })
    // Looking doesn't need the service.
    expect(await open("bob", shop)).toBe(200)
    expect(commits).toEqual([])
  })
})

it.each([
  { name: "ada", visible: ["plans", "shop"] },
  { name: "bob", visible: ["shop"] },
  { name: "cleo", visible: ["plans", "shop"] },
  { name: "eve", visible: ["plans", "rival"] },
  { name: "kim", visible: ["rival"] }
])("lists exactly the projects that open for $name", async ({ name, visible }) => {
  await records.addTeam({ organizationId: contoso, name: "Planning", people: [people.get("cleo")!], projects: [plans] })
  await records.inviteGuest(rival, emailOf("kim"), "viewer")
  await records.inviteGuest(plans, emailOf("eve"), "reviewer")
  // Without an account, nobody comes in through the repository.
  unconnected.add(name)

  const listed = await listOrganizations({
    person: { id: people.get(name)!, email: emailOf(name) },
    members: workosMembers(workos),
    records
  })

  const answers = await Promise.all(
    Object.entries({ plans, rival, shop }).map(async ([project, id]) => ({ project, status: await open(name, id) }))
  )

  const opened = answers.filter(({ status }) => status === 200).map(({ project }) => project)

  expect(opened).toEqual(visible)
  expect(listed.flatMap(({ projects }) => projects.map((project) => project.name)).toSorted()).toEqual(visible)
})

it("knows people by the same ID after they connect their account", async () => {
  const readMe = async () => (await (await ask("bob", `/projects/${shop}/api/project`)).json()).me

  unconnected.add("bob")
  const before = await readMe()
  unconnected.delete("bob")

  expect(before).toMatchObject({ id: emailOf("bob") })
  expect(await readMe()).toEqual(before)
})

describe("in another organization", () => {
  /** Everything that Eve can ask for in a project, as an admin of her own organization. */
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
    expect(await askWhyNot("kim", plans)).toMatchObject({ reason: "cannotPush" })
    rights.set("kim at git/plans", CAN_PUSH)
    expect(await approve("kim", plans)).toBe(200)
  })
})

describe("what people from outside learn about others", () => {
  const author = (name: string) => ({ name, email: emailOf(name) })

  /** Nora has never said her name, so she goes by her address. */
  const nora = { name: emailOf("nora"), email: emailOf("nora") }

  /** The answer always says this about the one who asks. */
  const own = { id: emailOf("kim"), name: "kim", email: emailOf("kim") }

  const review = (reviewer: typeof nora, note = "") => ({ reviewer, submittedAt: EARLIER, note })

  const accepted = run.results.map((result) => ({
    ...result,
    decisions: { image: "accepted", violations: null } as const
  }))

  const filesOf = (project: string) => runsIn(projectObjects(r2Binding(bucket), { organization: contoso, project }))

  const read = (name: string, path: string) => ask(name, `/projects/${plans}/api${path}`)

  /** Every address that shows something, from the code that answers them. So a new one is in here, too. */
  async function listAddresses(): Promise<readonly string[]> {
    const code = await readFile(new URL("../../refracto/src/review/handleRequest.ts", import.meta.url), "utf8")
    const components: { id: string }[] = await (await read("ada", "/components")).json()

    const examples = new Map([
      ["accounts", "forge"],
      ["components", components[0]!.id],
      ["groups", "designers"],
      ["people", people.get("bob")!],
      ["pictures", image],
      ["previews", image],
      ["projects", plans],
      ["repositories", encodeURIComponent("git/plans")],
      ["runs", run.id],
      ["stories", run.results[0]!.storyId],
      ["teams", "designers"]
    ])

    const patterns = Array.from(code.matchAll(/\["GET", ([^\]]+)\]/g), ([, parts]) => parts!.split(", "))

    const paths = patterns.map((parts) =>
      parts.map((part, index) => (part === "P.string" ? examples.get(JSON.parse(parts[index - 1]!)) : JSON.parse(part)))
    )

    // Whoever adds an address with another ID in it says here what the ID can be.
    expect(paths.filter((parts) => parts.includes(undefined))).toEqual([])

    return [
      ...paths.map((parts) => `/${parts.join("/")}`),
      `/runs/${STORYBOOK_RUN}`,
      `/runs/${STARTED}`,
      `/runs/${STARTED}/overview`,
      "/runs?limit=10",
      "/runs?author=n",
      "/search?text=n",
      "/search?text=button",
      "/people?text=n"
    ]
  }

  const STARTED = createRunId(new Date())

  /** Reads all of them, and returns those that say someone else's address. */
  async function findAddressesIn(name: string, paths: readonly string[]) {
    const answers = await Promise.all(
      paths.map(async (path) => {
        const answer = await read(name, path)

        return { path, status: answer.status, text: (await answer.text()).replaceAll(emailOf(name), "their own") }
      })
    )

    return {
      opened: answers.filter(({ status }) => status === 200).map(({ path }) => path),
      withAddresses: answers.filter(({ text }) => text.includes("@example.com")).map(({ path }) => path)
    }
  }

  beforeEach(async () => {
    await records.inviteGuest(plans, emailOf("kim"), "reviewer")
    rights.set("kim at git/plans", CAN_PUSH)
    const files = filesOf(plans)

    await files.updateRun(run.id, async (sliced) =>
      changeSlices(sliced, (saved) => ({
        ...saved,
        author: nora,
        results: accepted,
        earlyApprovals: [review(nora, "A good start."), review(author("bob"))],
        review: review(nora, "Nice work."),
        beforeReview: { review: review(author("bob")), results: {} }
      }))
    )
    await files.updateRun(STORYBOOK_RUN, async (sliced) =>
      changeSlices(sliced, (saved) => ({ ...saved, author: author("kim") }))
    )
    await files.started.save({
      id: STARTED,
      project: "plans",
      branch: "smaller",
      commit: "def",
      title: "Smaller buttons",
      author: nora,
      startedAt: new Date().toISOString(),
      isUploadingStorybook: false,
      hasStopped: false
    })
  })

  it("never includes an address, wherever they look", async () => {
    const paths = await listAddresses()
    const [member, guest] = [await findAddressesIn("ada", paths), await findAddressesIn("kim", paths)]

    expect(guest.withAddresses).toEqual([])
    // People in the organization see some on the same pages, so there was something to leave out.
    expect(member.withAddresses.filter((path) => guest.opened.includes(path))).toEqual([
      "/last-steps",
      "/search",
      "/runs",
      "/branches",
      `/runs/${run.id}`,
      `/runs/${run.id}/overview`,
      `/runs/${run.id}/record`,
      "/components/button",
      "/people",
      "/approvers",
      `/runs/${STORYBOOK_RUN}`,
      `/runs/${STARTED}`,
      `/runs/${STARTED}/overview`,
      "/runs?limit=10",
      "/runs?author=n",
      "/search?text=n",
      "/search?text=button"
    ])
  })

  it("also leaves them out for people who come through the repository", async () => {
    await filesOf(shop).updateRun(run.id, async (sliced) =>
      changeSlices(sliced, (saved) => ({ ...saved, author: nora, review: review(nora) }))
    )
    rights.set("kim at git/shop", CAN_PUSH)

    const readRun = async (name: string) => (await ask(name, `/projects/${shop}/api/runs/${run.id}`)).json()

    expect(await readRun("kim")).toMatchObject({ author: { name: "nora", email: null } })
    expect(await readRun("cleo")).toMatchObject({ author: { id: nora.email, ...nora } })
  })

  it("still tells people apart, and says who they are themselves", async () => {
    const readRun = async (id: string) => (await read("kim", `/runs/${id}`)).json()
    const readRecord = async (id: string) => (await (await read("kim", `/runs/${id}/record`)).json()).run
    const { author: writer, reviewers } = await readRun(run.id)
    const runs = await (await read("kim", "/runs")).json()
    const approvers = await (await read("kim", "/approvers")).json()

    expect(reviewers).toMatchObject([{ person: writer }])
    expect(runs).toMatchObject([{ author: writer }, { author: own }, { author: writer }])
    expect(approvers).toMatchObject([{ person: writer }, { person: { name: "bob", email: null } }])
    expect(approvers[1].person.id).not.toBe(writer.id)

    expect(await readRun(STORYBOOK_RUN)).toMatchObject({ author: own })
    expect(await readRecord(STORYBOOK_RUN)).toMatchObject({ author: author("kim") })
    expect(await (await read("kim", "/project")).json()).toMatchObject({ me: own })
  })

  it("doesn't tell them who has an address when they search for one", async () => {
    const countRuns = async (name: string, wanted: string) =>
      (await (await read(name, `/runs?author=${encodeURIComponent(wanted)}`)).json()).length

    expect(await Promise.all([nora.email, "example", "nora"].map((text) => countRuns("ada", text)))).toEqual([2, 2, 2])
    expect(await Promise.all([nora.email, "example", "nora"].map((text) => countRuns("kim", text)))).toEqual([0, 0, 2])
    expect(await countRuns("kim", emailOf("kim"))).toBe(1)

    const find = async (text: string) => (await read("kim", `/search?text=${encodeURIComponent(text)}`)).json()
    expect((await find(nora.email)).results).toEqual([])
    expect((await find("example")).results).toEqual([])
    expect((await find("nora")).results).not.toEqual([])
  })

  it("doesn't name people whom the organization removed", async () => {
    await records.removePerson(contoso, { id: people.get("bob")!, email: emailOf("bob") })

    expect(await (await read("kim", "/approvers")).json()).toMatchObject([{ person: { name: "nora", email: null } }])
  })

  it("stays in the saved runs when they change one", async () => {
    const path = `/projects/${plans}/api/runs/${run.id}/review`
    const refused = await send("kim", path, "DELETE")
    expect(refused.status).toBe(422)
    expect((await refused.json()).message).toBe("nora reviewed this run last, so only they can take that review back.")

    expect(await approve("kim", plans)).toBe(200)
    expect(await filesOf(plans).loadRun(run.id)).toMatchObject({
      author: nora,
      review: { reviewer: author("kim") },
      earlyApprovals: [{ reviewer: nora }, { reviewer: author("bob") }],
      beforeReview: { review: { reviewer: nora } }
    })

    expect((await send("kim", path, "DELETE")).status).toBe(200)
    expect(await filesOf(plans).loadRun(run.id)).toMatchObject({ author: nora, review: { reviewer: nora } })
  })

  it("leaves a note to whoever wrote it when they answer it", async () => {
    await hire("nora", contoso, "admin")
    const path = `/projects/${plans}/api/runs/${run.id}/conversations/review/messages`
    const answer = { text: "Thanks!", mentions: [], pictures: [] }
    expect((await send("kim", path, "POST", answer)).status).toBe(200)

    const readNote = async (name: string) =>
      (await (await read(name, `/runs/${run.id}/conversations`)).json()).find(
        ({ id }: { id: string }) => id === "review"
      )

    const written = { text: "Nice work." }
    expect(await readNote("nora")).toMatchObject({
      messages: [{ ...written, author: { id: nora.email } }, { text: "Thanks!" }]
    })
    expect(await readNote("kim")).toMatchObject({
      messages: [{ ...written, author: { name: "nora", email: null } }, { author: own }]
    })
  })
})

describe("someone from outside who works in the repository", () => {
  it("gets into its project, as a reviewer when they can push and as a viewer when they can only read", async () => {
    expect(await open("kim", shop)).toBe(404)

    rights.set("kim at git/shop", { canRead: true, canPush: false, isPrivate: true })
    dashboard = openDashboard()
    expect(await open("kim", shop)).toBe(200)
    expect(await askWhyNot("kim", shop)).toMatchObject({ status: 403, reason: "viewer" })

    rights.set("kim at git/shop", CAN_PUSH)
    expect(await approve("kim", shop)).toBe(200)
    expect([await open("kim", plans), await open("kim", rival)]).toEqual([404, 404])
  })

  it("doesn't get in for reading a public repository, because everyone can", async () => {
    rights.set("kim at git/shop", { canRead: true, canPush: false, isPrivate: false })
    expect(await open("kim", shop)).toBe(404)

    rights.set("kim at git/shop", { ...CAN_PUSH, isPrivate: false })
    dashboard = openDashboard()
    expect(await open("kim", shop)).toBe(200)
  })

  it("gets in as soon as they connect their account", async () => {
    rights.set("kim at git/shop", CAN_PUSH)
    unconnected.add("kim")
    expect(await open("kim", shop)).toBe(404)

    unconnected.delete("kim")
    expect(await open("kim", shop)).toBe(200)
  })

  it("gets in as soon as they connect the same account again", async () => {
    rights.set("kim at git/shop", "expired")
    expect(await open("kim", shop)).toBe(404)

    rights.set("kim at git/shop", CAN_PUSH)
    expect(await open("kim", shop)).toBe(200)
  })

  it("doesn't get in with a repository of their own that has taken over the old name", async () => {
    rights.set("kim at git/shop", CAN_PUSH)
    takenOver.add("git/shop")

    expect(await open("kim", shop)).toBe(404)
    expect(await approve("kim", shop)).toBe(404)
    // Even a reviewer can't commit an approval there.
    expect(await askWhyNot("bob", shop)).toMatchObject({ reason: "cannotPush" })
    expect(commits).toEqual([])
  })

  it("doesn't get into a project that is only for some teams", async () => {
    rights.set("kim at git/plans", CAN_PUSH)

    expect(await open("kim", plans)).toBe(404)
    expect(await approve("kim", plans)).toBe(404)
  })

  it("stays out after an admin has removed them", async () => {
    await records.removePerson(contoso, { id: people.get("bob")!, email: emailOf("bob") })
    await records.removePerson(contoso, { id: people.get("kim")!, email: emailOf("kim") })
    rights.set("kim at git/shop", CAN_PUSH)

    expect(await Promise.all(["bob", "kim"].map((name) => open(name, shop)))).toEqual([404, 404])
    expect(await Promise.all(["bob", "kim"].map((name) => approve(name, shop)))).toEqual([404, 404])
  })

  it("isn't named as someone to ask for an approval once they are removed", async () => {
    const readNames = async () => (await ask("cleo", `/projects/${shop}/api/approvers`)).json()
    await approve("bob", shop)

    expect(await readNames()).toEqual([
      { person: { id: emailOf("bob"), name: "bob", email: emailOf("bob") }, approvedAt: expect.any(String) }
    ])

    await records.removePerson(contoso, { id: people.get("bob")!, email: emailOf("bob") })
    expect(await readNames()).toEqual([])
  })

  it("gets no more than their role in the organization", async () => {
    // Cleo can push, but an admin made them a viewer.
    expect(await askWhyNot("cleo", shop)).toMatchObject({ reason: "viewer" })
  })

  it("isn't told that the project doesn't exist while the service isn't answering", async () => {
    rights.set("kim at git/shop", null)
    expect(await open("kim", shop)).toBe(503)

    rights.set("kim at git/shop", CAN_PUSH)
    expect(await open("kim", shop)).toBe(200)
  })

  it("loses the project with the repository: at once for approving, and after five minutes for looking", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    rights.set("kim at git/shop", CAN_PUSH)
    expect(await open("kim", shop)).toBe(200)

    rights.delete("kim at git/shop")
    vi.advanceTimersByTime(FIVE_MINUTES - 1000)
    expect(await open("kim", shop)).toBe(200)
    expect(await approve("kim", shop)).toBe(404)
    expect(await open("kim", shop)).toBe(404)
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

  it("is out when their organization switches them off at WorkOS, even if they can still push", async () => {
    const { data } = await workos.userManagement.listOrganizationMemberships({ userId: people.get("bob")! })
    await workos.userManagement.deactivateOrganizationMembership(data[0]!.id)

    expect(await open("bob", shop)).toBe(404)
    expect(await approve("bob", shop)).toBe(404)
  })

  it("only has what the repository gives them after leaving their organization", async () => {
    const { data } = await workos.userManagement.listOrganizationMemberships({ userId: people.get("ada")! })
    await workos.userManagement.deleteOrganizationMembership(data[0]!.id)

    expect([await open("ada", shop), await open("ada", plans)]).toEqual([200, 404])

    rights.delete("ada at git/shop")
    dashboard = openDashboard()
    expect(await open("ada", shop)).toBe(404)
  })
})

describe("someone who has signed in with an invitation", () => {
  /** WorkOS already counts them as working there then. */
  async function inviteAndSignIn(name: string, role: Role) {
    const answer = await send("ada", `/projects/${shop}/api/organization/people`, "POST", {
      emails: [emailOf(name)],
      role,
      teamIds: [],
      projectId: null
    })

    expect(answer.status).toBe(200)
    const { data } = await workos.userManagement.listInvitations({ email: emailOf(name) })
    const { token } = data.find(({ state }) => state === "pending")!
    await letInvitedSignIn(workos, token)
    const { workosOrganizationId } = (await records.findProject(shop))!
    expect(await workosMembers(workos).findRole(people.get(name)!, workosOrganizationId)).toBe(role)

    return token
  }

  /** Every address that says something about the organization. The two lists only leave it out. */
  async function look(name: string) {
    const inProject = ["runs", "project", "organization", "organization/people", "organization/projects", "teams"]
    const pages = await Promise.all(inProject.map((page) => ask(name, `/projects/${shop}/api/${page}`)))
    const settings = await ask(name, `/projects/${shop}/api/project/details`)
    const [list, options] = await Promise.all(["/api/projects", "/api/new-project"].map((path) => ask(name, path)))
    const { organizations } = await options!.json()

    return {
      pages: [...pages, settings].map(({ status }) => status),
      listed: (await list!.json()).length,
      canCreateIn: organizations.map((organization: { name: string }) => organization.name)
    }
  }

  it("is only in the organization once they have joined", async () => {
    const token = await inviteAndSignIn("kim", "admin")

    expect(await look("kim")).toEqual({ pages: [404, 404, 404, 404, 404, 404, 404], listed: 0, canCreateIn: [] })
    expect(await approve("kim", shop)).toBe(404)
    expect((await send("kim", `/projects/${shop}/api/organization/people`, "POST")).status).toBe(404)

    expect((await send("kim", `/api/invitations/${token}/accept`, "POST")).status).toBe(200)

    expect(await look("kim")).toEqual({
      pages: [200, 200, 200, 200, 200, 200, 200],
      listed: 1,
      canCreateIn: ["Contoso"]
    })
  })

  it("stays out after the last day of the invitation", async () => {
    const token = await inviteAndSignIn("kim", "reviewer")
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 8 * DAY_MS })

    expect((await send("kim", `/api/invitations/${token}/accept`, "POST")).status).toBe(410)
    expect(await look("kim")).toEqual({ pages: [404, 404, 404, 404, 404, 404, 404], listed: 0, canCreateIn: [] })
  })

  it("can still come through the repository, as before the invitation", async () => {
    rights.set("kim at git/shop", CAN_PUSH)
    await inviteAndSignIn("kim", "viewer")

    expect(await open("kim", shop)).toBe(200)
    expect((await ask("kim", `/projects/${shop}/api/organization/people`)).status).toBe(404)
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
  await hire("dan", contoso, "auditor")

  expect(await open("dan", shop)).toBe(200)
  expect(await approve("dan", shop)).toBe(403)
})

it("starts with the projects, because every other page belongs to one of them", async () => {
  const open = async (path: string) => (await ask("ada", path)).headers.get("location")

  expect(await open("/")).toBe(`${ORIGIN}/projects`)
  expect(await open("/projects")).toBeNull()
  expect(await open(`/projects/${shop}/runs`)).toBeNull()
  // Links in pull requests from before addresses had the project.
  expect(await open("/runs/run-1")).toBeNull()
})

describe("the list of projects", () => {
  const read = async (name: string, path: string) => (await ask(name, path)).json()

  it("shows each project as its own page does, and marks the open one", async () => {
    await approve("bob", shop)

    const [organization] = await read("ada", `/projects/${shop}/api/projects`)
    const [project] = (await read("ada", `/projects/${shop}/api/projects?text=git/shop`))[0].projects

    expect(organization).toMatchObject({ id: contoso, name: "Contoso", canCreate: true, teams: [] })
    expect(organization.projects.map(({ id, isOpen }: ProjectSummary) => [id, isOpen])).toEqual([
      [shop, true],
      [plans, false]
    ])
    expect(project).toMatchObject({
      name: "shop",
      repository: "git/shop",
      folder: null,
      newestRun: { outcome: "approved" },
      waiting: { count: 1 }
    })
  })

  it("leaves out everything that someone can't open, with and without a project in the address", async () => {
    await records.addTeam({ organizationId: contoso, name: "Secret merger", projects: [plans] })

    const idsFor = async (name: string, path: string) =>
      (await read(name, path)).flatMap(({ projects, teams }: OrganizationProjects) =>
        [...projects, ...teams.flatMap((team) => team.projects)].map(({ id }) => id)
      )

    for (const path of ["/api/projects", `/projects/${shop}/api/projects`, `/projects/${rival}/api/projects`]) {
      expect(await idsFor("cleo", path)).toEqual([shop])
      expect(await idsFor("eve", path)).toEqual([rival])
      expect(await idsFor("kim", path)).toEqual([])
    }

    expect(JSON.stringify(await read("cleo", "/api/projects"))).not.toContain("Secret")
  })

  it("finds the project of a repository", async () => {
    const find = async (question: string) =>
      (await read("ada", `/api/projects?${question}`)).flatMap(({ projects }: OrganizationProjects) =>
        projects.map(({ id }) => id)
      )

    expect(await find("host=forge.example&repository=git/shop")).toEqual([shop])
    expect(await find("host=git.contoso.example&repository=git/shop")).toEqual([])
    expect(await find("repository=git/sho")).toEqual([])
  })

  it("shows a team only to those who can open one of its projects", async () => {
    const team = await records.addTeam({ organizationId: contoso, name: "Planning", projects: [plans] })
    const path = `/api/projects/teams/${team}`

    expect(await read("ada", path)).toMatchObject({ name: "Planning", canCreate: true, projects: [{ id: plans }] })
    expect((await ask("cleo", path)).status).toBe(404)
    expect((await ask("eve", path)).status).toBe(404)
    expect((await ask("eve", `/api/projects/teams/${contoso}-none`)).status).toBe(404)
  })

  it("says so while the database isn't answering", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.spyOn(records, "findOrganizations").mockRejectedValue(new Error("The database is away."))

    expect((await ask("ada", "/api/projects")).status).toBe(503)
  })
})

describe("how a project is doing", () => {
  const stateOf = async (project: string) => (await records.findState(project))?.newestRun?.outcome

  /** Opens the list of runs, and waits for what goes on after the answer. */
  async function readRuns(name: string, project: string): Promise<string> {
    const list = await (await ask(name, `/projects/${project}/api/runs`)).text()
    await Promise.all(later.splice(0))

    return list
  }

  it("is known after someone opens its runs, and changes with every review", async () => {
    expect(await stateOf(shop)).toBeUndefined()

    await readRuns("cleo", shop)
    expect(await records.findState(shop)).toMatchObject({
      newestRun: { outcome: "review", startedAt: run.startedAt },
      waiting: { count: 2, startedAt: run.startedAt }
    })

    expect(await approve("bob", shop)).toBe(200)
    expect(await records.findState(shop)).toMatchObject({
      newestRun: { outcome: "approved", startedAt: run.startedAt },
      waiting: { count: 1, startedAt: EARLIER }
    })
    expect(await stateOf(rival)).toBeUndefined()
  })

  it("shows pictures at the project's own address", async () => {
    await readRuns("ada", plans)
    const [picture] = (await records.findState(plans))!.pictures

    expect(picture!.url).toMatch(`/projects/${plans}/api/pictures/`)
    expect((await ask("ada", picture!.url)).status).toBe(200)
    expect((await ask("cleo", picture!.url)).status).toBe(404)
  })

  it("shows a picture in the list of runs that arrived after its run and before the list was last open", async () => {
    const objects = projectObjects(r2Binding(bucket), { organization: contoso, project: shop })
    const late = "b".repeat(64)

    const outcome = {
      status: "captured",
      visual: { status: "new", image: late, previous: null },
      accessibility: { status: "off" },
      content: null
    } as const

    const results = run.results.map((result) => ({ ...result, outcome }))
    await runsIn(objects).saveRun({ ...run, id: "late-picture", results })

    expect(await readRuns("cleo", shop)).not.toContain(`/api/pictures/${late}`)

    await imagesIn(objects).write(late, picture)
    await readRuns("cleo", shop)
    expect(await readRuns("cleo", shop)).toContain(`/api/pictures/${late}`)
  })

  it("is only worked out again when the list of runs says something else", async () => {
    const find = vi.spyOn(records, "findState")
    const save = vi.spyOn(records, "saveState")
    await readRuns("cleo", shop)

    expect(save).toHaveBeenCalledOnce()

    find.mockClear()
    await readRuns("cleo", shop)

    expect(find).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledOnce()

    const objects = projectObjects(r2Binding(bucket), { organization: contoso, project: shop })
    await runsIn(objects).saveRun({ ...run, id: "past-the-server", startedAt: "2026-02-01T00:00:00.000Z" })
    await readRuns("cleo", shop)

    expect((await records.findState(shop))?.newestRun?.startedAt).toBe("2026-02-01T00:00:00.000Z")
  })

  it("has the stories of a run on the main branch that ends after a newer one", async () => {
    await readRuns("cleo", shop)
    const before = await records.findState(shop)
    const [story] = run.results

    const older = {
      ...run,
      id: "slow-run",
      branch: "main",
      startedAt: "2025-12-01T00:00:00.000Z",
      results: ["one", "two", "three"].map((storyId) => ({
        ...story!,
        storyId,
        key: `${storyId}/default`,
        decisions: { image: "accepted" as const, violations: null }
      }))
    }

    await runsIn(projectObjects(r2Binding(bucket), { organization: contoso, project: shop })).saveRun(older)
    await readRuns("cleo", shop)

    expect(before).toMatchObject({ storyCount: 1 })
    expect(await records.findState(shop)).toMatchObject({
      newestRun: before!.newestRun,
      waiting: before!.waiting,
      storyCount: 3
    })
  })

  describe("when CI saves a run past the dashboard", () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }))

    const storageOf = (project: string) => projectObjects(r2Binding(bucket), { organization: contoso, project })

    /** Opens only the list, and waits for what goes on after the answer. */
    async function look(name: string) {
      const list = await (await ask(name, "/api/projects")).text()
      await Promise.all(later.splice(0))

      return list
    }

    it("is known in the second answer to a page, however soon it asks", async () => {
      const readState = async (check: string) => {
        const [organization] = await (await ask("cleo", `/api/projects?check=${check}`)).json()

        return organization.projects[0].newestRun?.outcome
      }

      expect(await readState("never")).toBeUndefined()
      expect(await readState("before")).toBe("review")
    })

    it("is known to the next one who opens the list", async () => {
      await look("cleo")
      expect(await stateOf(shop)).toBe("review")

      const isFine = { image: "accepted" as const, violations: null }
      const startedAt = "2026-02-01T00:00:00.000Z"
      const results = run.results.map((result) => ({ ...result, decisions: isFine }))
      await runsIn(storageOf(shop)).saveRun({ ...run, id: startedAt, startedAt, results })
      vi.advanceTimersByTime(60_000)

      expect(await look("cleo")).not.toContain(startedAt)
      expect(await look("cleo")).toContain(startedAt)
      expect(await stateOf(shop)).toBe("approved")
    })

    it("is looked for once a minute at most, and reads no runs that it knows", async () => {
      await look("cleo")
      const list = vi.spyOn(bucket, "list")
      const get = vi.spyOn(bucket, "get")
      await look("cleo")

      expect(list).not.toHaveBeenCalled()

      vi.advanceTimersByTime(60_000)
      await Promise.all([look("cleo"), look("bob")])
      const listed = list.mock.calls.filter(([{ prefix }]) => prefix.includes(shop))

      expect(listed).toHaveLength(1)
      expect(get).not.toHaveBeenCalled()
    })

    it("is only looked for in projects that the person can open", async () => {
      await look("eve")

      expect(await stateOf(rival)).toBe("review")
      expect(await stateOf(shop)).toBeUndefined()
    })

    it("is found later when the storage wasn't answering, and other projects don't wait for it", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined)
      const working = { ...bucket }

      const away = vi.spyOn(bucket, "list").mockImplementation(async (options) => {
        if (options.prefix.includes(shop)) {
          throw new Error("The storage is away.")
        }

        return working.list(options)
      })

      await look("ada")
      expect([await stateOf(shop), await stateOf(plans)]).toEqual([undefined, "review"])

      away.mockRestore()
      vi.advanceTimersByTime(60_000)
      await look("ada")
      expect(await stateOf(shop)).toBe("review")
    })

    it("takes the projects that wait the longest first", async () => {
      const take = async (most: number) => {
        const taken = await records.takeUnchecked([shop, plans, rival], { since: new Date(), most })
        vi.advanceTimersByTime(1000)

        return taken.map(({ project }) => project.id)
      }

      const first = await take(1)
      const others = await take(2)

      expect([...first, ...others].toSorted()).toEqual([shop, plans, rival].toSorted())
      expect(await take(1)).toEqual(first)
    })
  })

  it("is worked out after the answer, which doesn't wait for it", async () => {
    const isSaved = Promise.withResolvers<void>()
    vi.spyOn(records, "saveState").mockReturnValue(isSaved.promise)

    expect((await ask("cleo", `/projects/${shop}/api/runs`)).status).toBe(200)
    isSaved.resolve()
  })

  it("isn't corrected for someone who can't open the project", async () => {
    await readRuns("eve", shop)

    expect(await stateOf(shop)).toBeUndefined()
  })

  it("can be old for a while, but a review always counts", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    await readRuns("bob", shop)
    const away = vi.spyOn(records, "saveState").mockRejectedValue(new Error("The database is away."))

    expect(await approve("bob", shop)).toBe(200)
    expect(await stateOf(shop)).toBe("review")

    away.mockRestore()
    await readRuns("bob", shop)
    expect(await stateOf(shop)).toBe("approved")
  })
})

it("looks for the runs while it finds out what someone may do, and tells nobody else anything", async () => {
  const isListed = Promise.withResolvers<void>()
  const working = { list: bucket.list.bind(bucket), findGrants: records.findGrants.bind(records) }

  vi.spyOn(bucket, "list").mockImplementation((options) => {
    isListed.resolve()

    return working.list(options)
  })
  vi.spyOn(records, "findGrants").mockImplementation(async (...asked) => {
    await isListed.promise

    return working.findGrants(...asked)
  })

  const answer = await ask("cleo", `/projects/${shop}/api/runs`)
  await Promise.all(later.splice(0))
  const refused = await ask("eve", `/projects/${shop}/api/runs`)

  // The runs that it looked for in vain still get their rows, because someone else can wait for those.
  expect(later).toHaveLength(2)

  const steps = answer.headers
    .get("server-timing")
    ?.split(", ")
    .flatMap((part) => (part.includes(";dur=") ? [part.split(";")[0]] : []))

  expect(steps?.toSorted()).toEqual([
    "access",
    "files",
    "newRows",
    "project",
    "pullRequests",
    "reviewers",
    "rows",
    "session",
    "started",
    "total"
  ])
  expect(refused.status).toBe(404)
  expect(refused.headers.get("server-timing")).toBeNull()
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

describe("the settings of a project", () => {
  const change = (name: string, body: ProjectChange) => send(name, `/projects/${shop}/api/project`, "PATCH", body)
  const readName = async () => (await (await ask("ada", `/projects/${shop}/api/project`)).json()).name

  it("change what the project is called, on its own pages too", async () => {
    expect(await readName()).toBe("shop")
    expect((await change("ada", { name: "Web shop" })).status).toBe(200)
    expect(await readName()).toBe("Web shop")
  })

  it("close the project to people without a team", async () => {
    expect((await change("ada", { isOpenToEveryone: false, teamIds: [] })).status).toBe(200)
    expect(await Promise.all(["ada", "bob"].map((name) => open(name, shop)))).toEqual([200, 404])
  })

  it("take no change from another website", async () => {
    const path = `/projects/${shop}/api/project`
    const answer = await ask("ada", path, { method: "PATCH", body: JSON.stringify({ name: "Taken" }) })

    expect(answer.status).toBe(403)
    expect(await readName()).toBe("shop")
  })
})

describe("a new project", () => {
  const NEW = {
    organizationId: "",
    repository: "git/kite",
    folder: "",
    name: "Kite",
    teamIds: [],
    isOpenToEveryone: true
  }

  it("is in the list of its organization, and in no other one", async () => {
    rights.set("bob at git/kite", CAN_PUSH)
    const answer = await send("bob", "/api/projects", "POST", { ...NEW, organizationId: contoso })
    const { projectId } = await answer.json()

    expect((await ask("bob", `/api/projects/${projectId}/setup`)).status).toBe(200)
    expect(await (await ask("ada", "/api/projects?text=kite")).text()).toContain(projectId)
    expect(await (await ask("eve", "/api/projects?text=kite")).text()).not.toContain(projectId)
  })

  it("can't be created in someone else's organization, or from another website", async () => {
    rights.set("bob at git/kite", CAN_PUSH)
    const foreign = { method: "POST", body: JSON.stringify({ ...NEW, organizationId: contoso }) }

    expect((await send("bob", "/api/projects", "POST", { ...NEW, organizationId: fabrikam })).status).toBe(403)
    expect((await send("cleo", "/api/projects", "POST", { ...NEW, organizationId: contoso })).status).toBe(403)
    expect((await ask("bob", "/api/projects", foreign)).status).toBe(403)
  })
})

describe("a deleted project", () => {
  const filesOf = (organization: string, project: string) =>
    projectObjects(r2Binding(bucket), { organization: organization, project }).list("", 50)

  const finishLater = () => Promise.all(later.splice(0))

  it("is gone for everyone at once, and then its files go", async () => {
    const [others, theirs] = await Promise.all([filesOf(contoso, plans), filesOf(fabrikam, rival)])

    expect(await open("bob", shop)).toBe(200)
    expect((await send("bob", `/api/projects/${shop}`, "DELETE")).status).toBe(403)
    expect((await send("eve", `/api/projects/${shop}`, "DELETE")).status).toBe(404)
    expect(await filesOf(contoso, shop)).not.toEqual([])

    expect((await send("ada", `/api/projects/${shop}`, "DELETE")).status).toBe(204)
    expect(await Promise.all(["ada", "bob"].map((name) => open(name, shop)))).toEqual([404, 404])

    await finishLater()
    expect(await filesOf(contoso, shop)).toEqual([])
    expect(await filesOf(contoso, plans)).toEqual(others)
    expect(await filesOf(fabrikam, rival)).toEqual(theirs)
  })

  it("loses what a workflow saves later, once anyone looks at a list", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    await send("ada", `/api/projects/${shop}`, "DELETE")
    await finishLater()

    const files = projectObjects(r2Binding(bucket), { organization: contoso, project: shop })
    await runsIn(files).saveRun(run)
    vi.advanceTimersByTime(24 * 60 * 60_000)
    await ask("eve", "/api/projects")
    await finishLater()

    expect(await filesOf(contoso, shop)).toEqual([])
  })
})

describe("a project without runs", () => {
  let kite: string

  /** Opens the list, and then looks again once the server has counted the runs. */
  async function findInList(name: string): Promise<ProjectSummary | undefined> {
    await ask(name, "/api/projects")
    await Promise.all(later.splice(0))
    const organizations: OrganizationProjects[] = await (await ask(name, "/api/projects")).json()

    return organizations.flatMap(({ projects }) => projects).find(({ id }) => id === kite)
  }

  beforeEach(async () => {
    const place = { host: "forge.example", repositoryId: "kite", repository: "git/kite", folder: "apps/kite" }
    kite = (await records.addProject({ organizationId: contoso, name: "kite", ...place }))!
    rights.set("bob at git/kite", CAN_PUSH)
  })

  it("leads from the list to its setup, until its first run starts", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })

    expect(await findInList("bob")).toMatchObject({ isSettingUp: true })
    expect(await findInList("cleo")).toMatchObject({ isSettingUp: false })
    expect(await (await ask("bob", `/api/projects/${kite}/setup`)).json()).toMatchObject({
      name: "kite",
      dashboardUrl: `${ORIGIN}/projects/${kite}`
    })

    const files = projectObjects(r2Binding(bucket), { organization: contoso, project: kite })
    await runsIn(files).started.save({ ...run, isUploadingStorybook: false, hasStopped: false })
    vi.advanceTimersByTime(60_000)

    expect(await findInList("bob")).toMatchObject({ isSettingUp: false, newestRun: null })
  })

  it("leads to its runs when it had some, also when they are gone", async () => {
    await records.saveState(kite, {
      newestRun: null,
      pictures: [],
      storyCount: 12,
      waiting: null,
      isSettingUp: false,
      runs: "of files that are gone"
    })

    expect(await findInList("bob")).toMatchObject({ isSettingUp: false, newestRun: null, storyCount: null })
  })

  it("can be deleted from the dashboard, but not from another website", async () => {
    const foreign = { origin: "https://evil.example", "content-type": "application/json" }
    const attack = await ask("bob", `/api/projects/${kite}`, { method: "DELETE", headers: foreign, body: "{}" })

    expect(attack.status).toBe(403)
    expect(await findInList("bob")).toBeDefined()
    expect((await send("bob", `/api/projects/${kite}`, "DELETE")).status).toBe(204)
    expect(await findInList("bob")).toBeUndefined()
  })
})

describe("setting up an organization", () => {
  it("makes the founder its first admin", async () => {
    const id = await createOrganization({ workos, records, name: "Tailwind", founderId: people.get("kim")! })
    const kite = await addProject(id, "kite", false)

    expect(await open("kim", kite)).toBe(200)
    expect(await open("ada", kite)).toBe(404)
  })

  it("lets someone without an organization set one up, and create projects in it", async () => {
    expect(await (await ask("kim", "/api/projects")).json()).toEqual([])
    expect(await (await ask("kim", "/api/new-organization")).json()).toEqual({ invitation: null, organizations: [] })

    const answer = await send("kim", "/api/organizations", "POST", { name: "  Tailwind " })
    const { organizationId } = await answer.json()

    expect(await (await ask("kim", "/api/projects")).json()).toMatchObject([
      { id: organizationId, name: "Tailwind", canCreate: true, projects: [] }
    ])
  })

  it.each([{ name: " " }, { name: "x".repeat(101) }, {}])("refuses an organization with the name %j", async (body) => {
    const createOrganization = vi.spyOn(workos.organizations, "createOrganization")

    expect((await send("kim", "/api/organizations", "POST", body)).status).toBe(400)
    expect(createOrganization).not.toHaveBeenCalled()
  })

  it("takes no organization from another website", async () => {
    const headers = { origin: "https://evil.example", "content-type": "application/json" }
    const attack = await ask("kim", "/api/organizations", { method: "POST", headers, body: '{"name":"Tailwind"}' })

    expect(attack.status).toBe(403)
    expect(await (await ask("kim", "/api/projects")).json()).toEqual([])
  })

  it("says so when the organization wasn't saved", async () => {
    vi.spyOn(console, "error").mockReturnValue()
    vi.spyOn(records, "addOrganization").mockRejectedValue(new Error("The database isn't answering"))

    expect((await send("kim", "/api/organizations", "POST", { name: "Tailwind" })).status).toBe(503)
    expect(await (await ask("kim", "/api/projects")).json()).toEqual([])
  })

  it("lets nobody join an organization without an invitation", async () => {
    const answers = await Promise.all([
      ask("kim", "/api/new-organization?invitation=one"),
      send("kim", `/api/organizations/${contoso}/join`, "POST"),
      send("kim", "/api/invitations/one/accept", "POST")
    ])

    expect(answers.map(({ status }) => status)).toEqual([200, 403, 410])
    expect(await answers[0].json()).toEqual({ invitation: { state: "expired" }, organizations: [] })
    expect(await (await ask("kim", "/api/projects")).json()).toEqual([])
  })

  it("leaves nothing behind when it fails", async () => {
    vi.spyOn(records, "addOrganization").mockRejectedValue(new Error("The database isn't answering"))
    const founderId = people.get("kim")!

    await expect(createOrganization({ workos, records, name: "Tailwind", founderId })).rejects.toThrow(
      "isn't answering"
    )
    expect((await workos.organizations.listOrganizations()).data.map(({ name }) => name)).not.toContain("Tailwind")
  })
})
