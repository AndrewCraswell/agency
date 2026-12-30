import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type { Proposal, ProposalResult, PullRequestLink } from "@better-apps/refracto/contracts/proposals"
import type {
  BranchTip,
  NewRun,
  RunAgainResult,
  StartWorkflowResult
} from "@better-apps/refracto/contracts/workflowRuns"
import { createRunId } from "@better-apps/refracto/engine/runParts"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { fingerprintWith } from "./fingerprint.ts"
import { accountAt } from "./fixtures/accounts.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import type { Permission } from "./projectAccess.ts"
import { openProject } from "./projectPages.ts"

const OLD_WORKFLOW = "on:\n  push:\njobs:\n"
const NEW_WORKFLOW = "on:\n  push:\n  workflow_dispatch:\njobs:\n"
const PULL_REQUEST = { title: "Let people start Refracto by hand", number: 7, url: "https://forge.example/7" }
const SETTINGS = "https://forge.example/settings"
const STARTED_AT = new Date()
const RUN_ID = createRunId(STARTED_AT)

const RUN: NewRun = {
  id: RUN_ID,
  branch: "buttons",
  commit: "abc",
  title: "Bigger buttons",
  author: { name: "Ada", email: "ada@example.com" },
  startedAt: STARTED_AT.toISOString()
}

const BRANCH: BranchTip = {
  name: "buttons",
  isMain: false,
  title: "Bigger buttons",
  author: { name: "Ada", email: "ada@example.com" },
  committedAt: "2026-01-07T11:00:00Z"
}

let permission: Permission
let workflow: string
let startResult: StartWorkflowResult | Error
let againResult: RunAgainResult
let pullRequest: PullRequestLink | null
let proposalResult: ProposalResult
let proposed: Proposal[]

/** What the service was asked to do, and with whose token. */
let asked: string[][]
let runs: ReturnType<typeof runsIn>
let project: ReturnType<typeof openProject>

beforeEach(() => {
  permission = { isGranted: true }
  workflow = OLD_WORKFLOW
  startResult = { kind: "started", run: RUN }
  againResult = { kind: "started", run: { ...RUN, id: "2026-01-07T13-00-00-5-2Z" } }
  pullRequest = null
  proposalResult = { kind: "opened", pullRequest: PULL_REQUEST }
  proposed = []
  asked = []
  const objects = memoryObjects()
  runs = runsIn(objects)

  project = openProject({
    hideAddress: fingerprintWith("only-for-this-test"),
    id: "shop",
    name: "Shop",
    objects,
    access: {
      canOpen: async () => ({ isGranted: true }),
      canReview: async () => permission,
      canComment: async () => ({ isGranted: true }),
      canResolve: async () => permission,
      canSeeAddresses: async () => true
    },
    storybooks: { isolatesRuns: true, has: async () => false, letIn: async () => "" },
    repository: "contoso/shop",
    folder: "",
    host: {
      name: "Forge",
      address: "forge.example",
      readAccess: async () => null,
      checkProof: async () => null,
      files: () => {
        throw new Error("Nothing here reads a run's files.")
      },
      proposals: () => ({
        find: async () => pullRequest,
        async open(proposal) {
          proposed.push(proposal)

          return proposalResult
        }
      }),
      findPullRequests: async () => new Map(),
      repositories: () =>
        repositoriesWith(
          { [WORKFLOW_PATH]: workflow },
          { listAccounts: async () => [{ id: "1", name: "Contoso", pictureUrl: "", settingsUrl: SETTINGS }] }
        ),
      workflowRuns: (token, repository) => ({
        async findBranches(text) {
          asked.push([token, repository, "find", text])

          return [BRANCH]
        },
        async start(path, branch) {
          asked.push([token, repository, "start", path, branch])

          if (startResult instanceof Error) {
            throw startResult
          }

          return startResult
        },
        async startAgain(runId) {
          asked.push([token, repository, "again", runId])

          return againResult
        }
      })
    }
  })
})

afterEach(() => void vi.restoreAllMocks())

async function ask(path: string, method = "GET", body: { branch?: string } = {}) {
  const reviewer = {
    id: "ada",
    name: "Ada",
    email: "ada@example.com",
    accounts: accountAt("forge.example", "@ada", "token-of-ada")
  }

  const request = new Request(`https://refracto.example/api/${path}`, {
    method,
    ...(method === "POST" && { body: JSON.stringify(body) })
  })

  const answer = await project.answer(request, reviewer)

  return { status: answer.status, body: await answer.json() }
}

const start = () => ask("runs", "POST", { branch: "buttons" })

describe("starting a run", () => {
  it("finds branches with the person’s own account", async () => {
    expect(await ask("branches?text=%20butt")).toEqual({
      status: 200,
      body: [{ ...BRANCH, author: { id: "ada@example.com", name: "Ada", email: "ada@example.com" } }]
    })
    expect(asked).toEqual([["token-of-ada", "contoso/shop", "find", "butt"]])
  })

  it("shows the run at once", async () => {
    expect(await start()).toEqual({ status: 200, body: { kind: "started", runId: RUN_ID } })
    expect(asked).toEqual([["token-of-ada", "contoso/shop", "start", WORKFLOW_PATH, "buttons"]])

    const { body } = await ask("runs")
    expect(body).toMatchObject([{ id: RUN_ID, title: "Bigger buttons", branch: "buttons", outcome: "capturing" }])
  })

  it("says that the workflow can’t be started by hand yet, with the pull request that helps", async () => {
    startResult = { kind: "noTrigger" }
    expect(await start()).toEqual({ status: 200, body: { kind: "needsTrigger", pullRequest: null } })

    pullRequest = PULL_REQUEST
    expect(await start()).toEqual({ status: 200, body: { kind: "needsTrigger", pullRequest: PULL_REQUEST } })
  })

  it("says that only the branch is outdated", async () => {
    startResult = { kind: "noTrigger" }
    workflow = NEW_WORKFLOW

    expect(await start()).toEqual({ status: 200, body: { kind: "outdatedBranch", mainBranch: "trunk" } })
  })

  it("links to where an admin allows it", async () => {
    startResult = { kind: "notAllowed" }

    expect(await start()).toEqual({ status: 200, body: { kind: "notAllowed", settingsUrl: SETTINGS } })
    expect(await runs.started.listIds(1)).toEqual([])
  })

  it("passes on what the service says", async () => {
    startResult = { kind: "refused", message: "The workflow is turned off." }

    expect(await start()).toEqual({ status: 409, body: { message: "The workflow is turned off.", code: "notStarted" } })
  })

  it("keeps the reason to itself when the service fails", async () => {
    vi.spyOn(console, "error").mockReturnValue()
    startResult = new Error("secret details")

    expect(await start()).toEqual({
      status: 500,
      body: { message: "Forge isn’t answering right now. Try again in a minute.", code: "failed" }
    })
  })
})

describe("someone who may not start runs", () => {
  it.each([
    ["cannotPush", "On Forge, you can look at contoso/shop but not push to it."],
    ["notConnected", "Connect your Forge account to start runs."],
    ["viewer", "You can look at this project, but not start its runs."]
  ] as const)("hears why, and nothing happens (%s)", async (reason, message) => {
    permission = { isGranted: false, status: 403, reason, message: "About reviews." }
    const refusal = { status: 403, body: { message, reason, code: reason } }

    expect(await ask("branches")).toEqual(refusal)
    expect(await start()).toEqual(refusal)
    expect(await ask("branches/pull-request", "POST")).toEqual(refusal)
    expect(await ask(`runs/${RUN_ID}/again`, "POST")).toEqual(refusal)
    expect([asked, proposed]).toEqual([[], []])
  })
})

describe("the pull request for the workflow", () => {
  it("only adds the line that lets people start it", async () => {
    expect(await ask("branches/pull-request", "POST")).toEqual({
      status: 200,
      body: { kind: "opened", pullRequest: PULL_REQUEST }
    })
    expect(proposed[0]).toMatchObject({ branch: "refracto-start-runs", mainBranch: "trunk", path: WORKFLOW_PATH })
    expect(proposed[0]?.write(OLD_WORKFLOW)).toBe(NEW_WORKFLOW)
    expect(() => proposed[0]?.write(null)).toThrow("has no")
  })

  it("says who stands in the way", async () => {
    proposalResult = { kind: "branchRefused" }
    expect((await ask("branches/pull-request", "POST")).body).toEqual({ kind: "branchRefused" })

    proposalResult = { kind: "notAllowed" }
    expect((await ask("branches/pull-request", "POST")).body).toEqual({ kind: "notAllowed", settingsUrl: SETTINGS })
  })
})

describe("starting a run again", () => {
  it("shows the next attempt next to the one that failed", async () => {
    await runs.started.save({ ...RUN, project: "Shop", isUploadingStorybook: false, hasStopped: true })

    expect(await ask(`runs/${RUN_ID}/again`, "POST")).toEqual({
      status: 200,
      body: { kind: "started", runId: "2026-01-07T13-00-00-5-2Z" }
    })
    expect(await runs.started.load("2026-01-07T13-00-00-5-2Z")).toMatchObject({ project: "Shop", hasStopped: false })
  })

  it("only takes a run of this project", async () => {
    expect(await ask(`runs/${RUN_ID}/again`, "POST")).toEqual({
      status: 409,
      body: { message: "This run isn’t here anymore.", code: "notStarted" }
    })
    expect(asked).toEqual([])
  })
})
