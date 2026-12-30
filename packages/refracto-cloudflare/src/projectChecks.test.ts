import { CHECKS_FILE, DEFAULT_CHECKS, formatChecks, type Checks } from "@better-apps/refracto/checks"
import type { Proposal, ProposalResult, PullRequestLink } from "@better-apps/refracto/contracts/proposals"
import type { RepositoryAccess } from "@better-apps/refracto/contracts/repositoryHost"
import { memoryBranchFiles } from "@better-apps/refracto/fixtures/memoryBranchFiles"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import type { ProjectChecks } from "@better-apps/refracto/review/model"
import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { fingerprintWith } from "./fingerprint.ts"
import { accountAt } from "./fixtures/accounts.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import type { Permission } from "./projectAccess.ts"
import { openProject } from "./projectPages.ts"

const FILE = `apps/shop/${CHECKS_FILE}`
const BRANCH = "refracto-settings-shop"
const CHECKS: Checks = { ignoreBelowPercent: 0.1, flakyAfterRuns: 3, blocksNewIssues: true }
const NEXT: Checks = { ...CHECKS, blocksNewIssues: false }
const PULL_REQUEST = { title: "Change the settings", number: 7, url: "https://forge.example/7" }
const SETTINGS = "https://forge.example/settings"
const CANNOT_PUSH: Permission = { isGranted: false, status: 403, message: "", reason: "cannotPush" }

let permission: Permission
let repositoryAccess: RepositoryAccess
let content: string | null
let pullRequest: PullRequestLink | null
let result: ProposalResult
let proposed: Proposal[]
let branches: ReturnType<typeof memoryBranchFiles>
let project: ReturnType<typeof openProject>

beforeEach(() => {
  permission = { isGranted: true }
  repositoryAccess = { canRead: true, canPush: false, isPrivate: true }
  content = formatChecks(CHECKS)
  pullRequest = null
  result = { kind: "opened", pullRequest: PULL_REQUEST }
  proposed = []
  branches = memoryBranchFiles(BRANCH)

  project = openProject({
    hideAddress: fingerprintWith("only-for-this-test"),
    id: "shop",
    name: "Shop",
    objects: memoryObjects(),
    access: {
      canOpen: async () => ({ isGranted: true }),
      canReview: async () => permission,
      canComment: async () => ({ isGranted: true }),
      canResolve: async () => permission,
      canSeeAddresses: async () => true
    },
    storybooks: { isolatesRuns: true, has: async () => false, letIn: async () => "" },
    repository: "contoso/web",
    folder: "apps/shop",
    host: {
      name: "Forge",
      address: "forge.example",
      readAccess: async () => repositoryAccess,
      checkProof: async () => null,
      files: () => branches.files,
      proposals: () => ({
        find: async (branch) => (branch === BRANCH ? pullRequest : null),
        async open(proposal) {
          proposed.push(proposal)

          return result
        }
      }),
      findPullRequests: async () => new Map(),
      repositories: () =>
        repositoriesWith(content === null ? {} : { [FILE]: content }, {
          listAccounts: async () => [{ id: "1", name: "Contoso", pictureUrl: "", settingsUrl: SETTINGS }]
        }),
      workflowRuns: () => {
        throw new Error("Nothing here starts a run.")
      }
    }
  })
})

const ADA = { id: "ada", name: "Ada", email: "ada@example.com" }

async function send(
  method: string,
  address: string,
  { body, isConnected = true }: { body?: Checks; isConnected?: boolean } = {}
) {
  const request = new Request(`https://refracto.example/api/${address}`, {
    method,
    ...(body && { body: JSON.stringify(body) })
  })

  const accounts = isConnected ? accountAt("forge.example", "@ada", "token") : new Map()
  const response = await project.answer(request, { ...ADA, accounts })

  return { status: response.status, answer: await response.json() }
}

const load = async (): Promise<ProjectChecks> => (await send("GET", "checks")).answer
const open = () => send("POST", "checks/pull-request", { body: NEXT })

const propose = async (text: string) =>
  branches.files.commit({
    branch: BRANCH,
    parent: (await branches.files.findNewestCommit(BRANCH))!,
    files: new Map([[FILE, text]]),
    describe: () => "Change"
  })

describe("reading the settings", () => {
  it("shows what the main branch says", async () => {
    expect(await load()).toEqual({ settings: CHECKS, repository: "contoso/web", proposal: null, refusal: null })
  })

  it("shows the usual ones for a project without a file", async () => {
    content = null

    expect((await load()).settings).toEqual(DEFAULT_CHECKS)
  })

  it("adds the ones that wait in a pull request", async () => {
    pullRequest = PULL_REQUEST
    await propose(formatChecks(NEXT))

    expect((await load()).proposal).toEqual({ settings: NEXT, pullRequest: PULL_REQUEST })
  })

  it("still opens while the file in the pull request is broken", async () => {
    pullRequest = PULL_REQUEST
    await propose("{")

    expect((await load()).proposal).toEqual({ settings: CHECKS, pullRequest: PULL_REQUEST })
  })

  it("says which file is broken", async () => {
    content = "{"

    expect(await send("GET", "checks")).toEqual({
      status: 409,
      answer: {
        message: `Refracto can’t read the settings in ${FILE}. Check the file for typing mistakes.`,
        code: "settingsUnreadable"
      }
    })
  })

  it("tells people who can only look why they can’t change them", async () => {
    permission = CANNOT_PUSH
    expect(await load()).toMatchObject({
      settings: CHECKS,
      refusal: "On Forge, you can look at contoso/web but not push to it."
    })

    permission = { ...CANNOT_PUSH, reason: "viewer" }
    expect((await load()).refusal).toBe("You can look at this project, but not change its settings.")
  })

  it("needs an account that can open the repository", async () => {
    expect(await send("GET", "checks", { isConnected: false })).toEqual({
      status: 403,
      answer: {
        message: "Connect your Forge account to see and change these settings.",
        reason: "notConnected",
        code: "notConnected"
      }
    })

    permission = CANNOT_PUSH
    repositoryAccess = { canRead: false, canPush: false, isPrivate: true }
    expect(await send("GET", "checks")).toEqual({
      status: 403,
      answer: { message: "Your Forge account can’t open contoso/web.", reason: "cannotPush", code: "cannotPush" }
    })
  })

  it("says when the service isn’t answering", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue()
    vi.spyOn(branches.files, "read").mockRejectedValue(new Error("Bad gateway"))
    pullRequest = PULL_REQUEST

    expect(await send("GET", "checks")).toEqual({
      status: 500,
      answer: { message: "Forge isn’t answering right now. Try again in a minute.", code: "failed" }
    })
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })
})

describe("changing the settings", () => {
  it("opens a pull request on the project’s own branch", async () => {
    expect(await open()).toEqual({ status: 200, answer: { kind: "opened", pullRequest: PULL_REQUEST } })

    const [proposal] = proposed
    expect(proposal).toMatchObject({ branch: BRANCH, mainBranch: "trunk", path: FILE })
    expect(proposal?.write(formatChecks(CHECKS))).toBe(formatChecks(NEXT))
  })

  it("says who has to help", async () => {
    result = { kind: "notAllowed" }
    expect((await open()).answer).toEqual({ kind: "notAllowed", settingsUrl: SETTINGS })

    result = { kind: "branchRefused" }
    expect((await open()).answer).toEqual({ kind: "branchRefused" })
  })

  it("needs the permission to push", async () => {
    permission = CANNOT_PUSH

    expect(await open()).toEqual({
      status: 403,
      answer: {
        message: "On Forge, you can look at contoso/web but not push to it.",
        reason: "cannotPush",
        code: "cannotPush"
      }
    })
    expect(proposed).toEqual([])
  })

  it("only takes settings", async () => {
    const nonsense: Checks = { ...NEXT, ignoreBelowPercent: -1 }

    expect((await send("POST", "checks/pull-request", { body: nonsense })).status).toBe(400)
    expect(proposed).toEqual([])
  })
})
