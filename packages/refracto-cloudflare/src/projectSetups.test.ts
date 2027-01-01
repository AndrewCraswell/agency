import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { Proposal, ProposalResult, PullRequestLink } from "@better-apps/refracto/contracts/proposals"
import type { RepositoryAccess, RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { accountAt } from "./fixtures/accounts.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import { run } from "./fixtures/shopRun.ts"
import { organizationRecords, type OrganizationRecords } from "./organizationRecords.ts"
import { projectSetups, type ProjectSetups } from "./projectSetups.ts"
import { r2Binding } from "./r2Binding.ts"
import type { Role } from "./role.ts"

const ADDRESS = "https://refracto.example.com"
const WORKFLOW = "name: Refracto\n"

const FILES = {
  ".github/workflows/refracto.yml": WORKFLOW,
  "apps/shop/.storybook/main.ts": 'export default { stories: ["../src/**/*.stories.tsx"] }',
  "apps/shop/src/Button.stories.tsx": "",
  "apps/shop/src/Card.stories.tsx": "",
  "apps/blog/src/Post.stories.tsx": ""
}

const PULL_REQUEST = { title: "Add Refracto", number: 412, url: "https://forge.example/contoso/shop/412" }

const NO_PROJECT = { message: "There is no such project, or you can’t open it.", code: "notFound" }

let records: OrganizationRecords
let roles: Map<string, Role | "inactive">
let access: RepositoryAccess | "expired" | null
let repositories: RepositoryList
let objects: ReturnType<typeof r2Binding>
let setups: ProjectSetups
let shop: string

/** The open pull request of each branch. */
let pullRequests: Map<string, PullRequestLink>

/** What someone wanted to add to the repository, and with whose token. */
let proposed: [token: string, repository: string, proposal: Proposal][]
let proposalResult: ProposalResult

/** The projects that the rest of the server heard are gone. */
let deleted: string[]

/** Everyone's token is their name. */
let tokens: string[]

beforeEach(async () => {
  records = organizationRecords(await memoryDatabase())
  roles = new Map([
    ["ada", "admin"],
    ["bob", "reviewer"],
    ["cleo", "viewer"],
    ["dan", "inactive"]
  ])
  access = { canRead: true, canPush: true, isPrivate: true }
  repositories = repositoriesWith(FILES)
  objects = r2Binding(memoryBucket())
  tokens = []
  deleted = []
  pullRequests = new Map()
  proposed = []
  proposalResult = { kind: "opened", pullRequest: PULL_REQUEST }

  const forge: RepositoryHost = {
    name: "Forge",
    address: "forge.example",
    readAccess: async () => access,
    checkProof: async () => null,
    files: () => {
      throw new Error("Nothing here changes a repository.")
    },
    findPullRequests: async () => new Map(),
    proposals: (token, repository) => ({
      find: async (branch) => pullRequests.get(branch) ?? null,
      async open(proposal) {
        proposed.push([token, repository, proposal])

        return proposalResult
      }
    }),
    workflowRuns: () => {
      throw new Error("Nothing here starts a run.")
    },
    repositories(token) {
      tokens.push(token)

      return repositories
    }
  }

  setups = projectSetups({
    address: ADDRESS,
    objects,
    records,
    members: { findRole: async (id) => roles.get(id) ?? null },
    hosts: new Map([[forge.address, forge]]),
    onDelete: async (id) => void deleted.push(id)
  })

  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
  shop = await addProject("Shop", "apps/shop")
})

afterEach(() => void vi.restoreAllMocks())

async function addProject(name: string, folder: string, isOpenToEveryone = true) {
  const place = { host: "forge.example", repositoryId: "1", repository: "contoso/shop", folder }

  return (await records.addProject({ organizationId: "contoso", name, ...place, isOpenToEveryone }))!
}

const filesOf = (project: string) => runsIn(projectObjects(objects, { organization: "contoso", project }))

async function ask(name: string, path: string, { method = "GET", isConnected = true, body = "" } = {}) {
  const accounts = isConnected ? accountAt("forge.example", `@${name}`, name) : new Map()
  const reviewer = { id: name, name, email: `${name}@example.com`, accounts }
  const request = new Request(`${ADDRESS}/api/${path}`, { method, ...(body && { body }) })
  const answer = await setups.answer(request, reviewer, () => undefined)

  return answer && { status: answer.status, body: answer.status === 204 ? null : await answer.json() }
}

describe("the setup", () => {
  it("says where the repository is, and has its workflow", async () => {
    expect(await ask("bob", `projects/${shop}/setup`)).toEqual({
      status: 200,
      body: {
        id: shop,
        name: "Shop",
        repository: "contoso/shop",
        repositoryUrl: "https://forge.example/contoso/shop",
        folder: "apps/shop",
        mainBranch: "trunk",
        dashboardUrl: `${ADDRESS}/projects/${shop}`,
        workflowFile: WORKFLOW,
        pullRequest: null,
        canPush: true
      }
    })
    // Nobody sees more of the repository here than with their own account.
    expect(tokens).toEqual(["bob"])
  })

  it("has no workflow before the repository has one", async () => {
    repositories = repositoriesWith()

    expect(await ask("ada", `projects/${shop}/setup`)).toMatchObject({ status: 200, body: { workflowFile: null } })
  })
})

describe("the pull request", () => {
  const openPullRequest = (name = "bob", captureOn: string | null = "refracto") =>
    ask(name, `projects/${shop}/pull-request`, { method: "POST", body: JSON.stringify({ captureOn }) })

  it("adds the workflow in the person's own name, on a branch of the project's own", async () => {
    repositories = repositoriesWith()

    expect(await openPullRequest()).toEqual({ status: 200, body: { kind: "opened", pullRequest: PULL_REQUEST } })

    const [[token, repository, proposal] = []] = proposed
    expect([token, repository]).toEqual(["bob", "contoso/shop"])
    expect(proposal).toMatchObject({
      branch: `refracto-setup-${shop}`,
      mainBranch: "trunk",
      path: ".github/workflows/refracto.yml",
      title: "Add Refracto"
    })
    const text = proposal?.write(null)
    expect(text).toContain("      capture-on: refracto\n")
    expect(text).toContain(`dashboard: ${ADDRESS}/projects/${shop}`)
  })

  it("writes the explicit GitHub choice in the proposed workflow", async () => {
    repositories = repositoriesWith()
    await openPullRequest("ada", "github")
    expect(proposed[0]?.[2].write(null)).toContain("      capture-on: github\n")
  })

  it("adds a job to the file that another project has, and keeps its line breaks", async () => {
    const file = "jobs:\r\n  blog:\r\n    uses: some/workflow\r\n"
    repositories = repositoriesWith({ ".github/workflows/refracto.yml": file })

    await openPullRequest("ada", null)

    const text = proposed[0]?.[2].write(file) ?? ""
    expect(proposed[0]?.[2].title).toBe("Add Shop to Refracto")
    expect(text.startsWith(file)).toBe(true)
    expect(text).toContain("\r\n  shop:\r\n")
    expect(text.replaceAll("\r\n", "")).not.toContain("\n")
    expect(text).not.toContain("capture-on")
  })

  it("is known to everyone who sets up the project, while it is open", async () => {
    pullRequests.set(`refracto-setup-${shop}`, PULL_REQUEST)

    expect(await ask("ada", `projects/${shop}/setup`)).toMatchObject({ body: { pullRequest: PULL_REQUEST } })
  })

  it("needs someone who can push", async () => {
    access = { canRead: true, canPush: false, isPrivate: true }

    expect(await ask("bob", `projects/${shop}/setup`)).toMatchObject({ status: 200, body: { canPush: false } })
    expect(await openPullRequest()).toEqual({
      status: 403,
      body: {
        message: "Only people who can push to contoso/shop can add its workflow.",
        code: "cannotPush",
        reason: "cannotPush"
      }
    })
    expect(proposed).toEqual([])
  })

  it("says where an admin gives Refracto the permission", async () => {
    const account = { id: "1", pictureUrl: "", settingsUrl: "https://forge.example/contoso/settings" }
    proposalResult = { kind: "notAllowed" }
    expect(await openPullRequest()).toMatchObject({ body: { kind: "notAllowed", settingsUrl: null } })

    repositories = repositoriesWith(FILES, { listAccounts: async () => [{ ...account, name: "Contoso" }] })
    expect(await openPullRequest()).toMatchObject({ body: { kind: "notAllowed", settingsUrl: account.settingsUrl } })
  })

  it("says that the repository's rules are against it", async () => {
    proposalResult = { kind: "branchRefused" }

    expect(await openPullRequest()).toEqual({ status: 200, body: { kind: "branchRefused" } })
  })

  it.each(["http://capture.example", "somewhere", "javascript:alert(1)"])(
    "doesn't write %s into the file",
    async (place) => {
      expect(await openPullRequest("ada", place)).toMatchObject({ status: 400 })
      expect(proposed).toEqual([])
    }
  )
})

describe("the usage", () => {
  it("has last month's pushes, and the story files of this project alone", async () => {
    expect(await ask("bob", `projects/${shop}/usage`)).toEqual({
      status: 200,
      body: { pushes: 40, storyFiles: 2, isPublic: false }
    })
  })

  it("doesn't guess the story files when nobody can count them", async () => {
    const blog = await addProject("Blog", "apps/blog")
    access = { canRead: true, canPush: false, isPrivate: false }

    expect(await ask("bob", `projects/${blog}/usage`)).toMatchObject({ body: { storyFiles: null, isPublic: true } })
  })

  it("says so when the service doesn't answer", async () => {
    const report = vi.spyOn(console, "error").mockReturnValue()
    repositories = repositoriesWith(FILES, { countPushes: () => Promise.reject(new Error("down")) })

    expect(await ask("bob", `projects/${shop}/usage`)).toEqual({
      status: 503,
      body: { message: "Forge isn’t answering right now. Try again in a minute.", code: "notAnswering" }
    })
    expect(report).toHaveBeenCalled()
  })
})

describe("the first run", () => {
  const readFirstRun = () => ask("bob", `projects/${shop}/first-run`, { isConnected: false })

  const start = (change = {}) =>
    filesOf(shop).started.save({
      ...run,
      startedAt: new Date().toISOString(),
      isUploadingStorybook: false,
      hasStopped: false,
      ...change
    })

  it("waits for a pull request, takes its pictures, and then has a run to open", async () => {
    expect(await readFirstRun()).toMatchObject({ status: 200, body: { step: "pullRequest", problem: null } })

    await start()
    expect(await readFirstRun()).toMatchObject({ body: { step: "pictures", runId: null, problem: null } })

    await filesOf(shop).saveRun(run)
    expect(await readFirstRun()).toMatchObject({ body: { step: null, runId: run.id, problem: null } })
  })

  it.each([{ hasStopped: true }, { startedAt: "2026-01-01T00:00:00.000Z" }])(
    "says when it can't finish any more (%o)",
    async (change) => {
      await start(change)

      expect(await readFirstRun()).toMatchObject({ body: { step: "pictures", problem: { kind: "stopped" } } })
    }
  )
})

describe("who can set up a project", () => {
  const PARTS = [
    { method: "GET", part: "/setup" },
    { method: "GET", part: "/first-run" },
    { method: "POST", part: "/pull-request" },
    { method: "GET", part: "/usage" },
    { method: "DELETE", part: "" }
  ]

  it.each(PARTS)("isn't a viewer, a guest, or a stranger ($method $part)", async ({ method, part }) => {
    await records.inviteGuest(shop, "gus@example.com", "reviewer")

    expect(await ask("cleo", `projects/${shop}${part}`, { method })).toEqual({
      status: 403,
      body: { message: "You can look at this project, but not set it up.", code: "viewer", reason: "viewer" }
    })

    for (const name of ["dan", "gus", "eve"]) {
      expect(await ask(name, `projects/${shop}${part}`, { method })).toEqual({ status: 404, body: NO_PROJECT })
    }

    expect(await records.findProject(shop)).not.toBeNull()
    expect(tokens).toEqual([])
  })

  it.each(PARTS)("only sees the projects that are open to them ($method $part)", async ({ method, part }) => {
    const plans = await addProject("Plans", "apps/plans", false)
    const body = method === "POST" ? JSON.stringify({ captureOn: null }) : ""

    expect(await ask("bob", `projects/${plans}${part}`, { method })).toEqual({ status: 404, body: NO_PROJECT })
    expect(await ask("bob", `projects/nowhere${part}`, { method })).toEqual({ status: 404, body: NO_PROJECT })
    expect((await ask("ada", `projects/${plans}${part}`, { method, body }))?.status).toBeLessThan(300)
  })

  it("needs a connected account that can open the repository", async () => {
    const path = `projects/${shop}/setup`

    expect(await ask("bob", path, { isConnected: false })).toEqual({
      status: 403,
      body: {
        message: "Connect your Forge account to set up this project.",
        code: "notConnected",
        reason: "notConnected"
      }
    })

    access = "expired"
    expect(await ask("bob", path)).toMatchObject({ status: 403, body: { reason: "connectionExpired" } })

    access = { canRead: false, canPush: false, isPrivate: false }
    expect(await ask("bob", path)).toEqual({
      status: 403,
      body: { message: "Your Forge account can’t open contoso/shop.", code: "notAllowed" }
    })

    access = null
    expect(await ask("bob", path)).toMatchObject({ status: 503 })
    expect(tokens).toEqual([])
  })
})

describe("deleting a project", () => {
  it("works before its first run, without a connected account", async () => {
    expect(await ask("bob", `projects/${shop}`, { method: "DELETE", isConnected: false })).toEqual({
      status: 204,
      body: null
    })
    expect(await records.findProject(shop)).toBeNull()
    expect(deleted).toEqual([shop])
  })

  it("only works for admins when the project had runs, also when they are gone", async () => {
    const state = { newestRun: null, pictures: [], storyCount: 0, waiting: null, isSettingUp: false, runs: "" }
    await records.saveState(shop, state)

    expect(await ask("bob", `projects/${shop}`, { method: "DELETE" })).toMatchObject({ status: 403 })
    expect(deleted).toEqual([])
  })

  it.each(["started", "finished"])("only works for admins once a run has %s", async (state) => {
    const runs = filesOf(shop)
    await (state === "started"
      ? runs.started.save({ ...run, isUploadingStorybook: false, hasStopped: false })
      : runs.saveRun(run))

    expect(await ask("bob", `projects/${shop}`, { method: "DELETE" })).toEqual({
      status: 403,
      body: { message: "This project has runs now, so only admins can delete it.", code: "notAllowed" }
    })
    expect(await records.findProject(shop)).not.toBeNull()
    expect(deleted).toEqual([])

    expect(await ask("ada", `projects/${shop}`, { method: "DELETE" })).toEqual({ status: 204, body: null })
    expect(await records.findProject(shop)).toBeNull()
    expect(deleted).toEqual([shop])
  })
})

it("says so while the database isn't answering", async () => {
  const report = vi.spyOn(console, "error").mockReturnValue()
  vi.spyOn(records, "findProject").mockRejectedValue(new Error("down"))

  expect(await ask("bob", `projects/${shop}/setup`)).toMatchObject({ status: 503 })
  expect(report).toHaveBeenCalled()
})

it("tells whether a capture service answers", async () => {
  expect(await ask("bob", "capture-service?address=nowhere")).toEqual({ status: 200, body: { answers: false } })
})

it("leaves every other address to the rest of the dashboard", async () => {
  expect(await ask("bob", "projects")).toBeNull()
  expect(await ask("bob", `projects/${shop}`)).toBeNull()
  expect(await ask("bob", `projects/${shop}/setup`, { method: "PUT" })).toBeNull()
  expect(await ask("bob", "runs")).toBeNull()
})
