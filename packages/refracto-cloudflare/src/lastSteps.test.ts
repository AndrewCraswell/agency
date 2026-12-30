import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { briefsOf } from "@better-apps/refracto/review/local/briefsOf"
import { expect, it } from "vite-plus/test"
import { accountAt } from "./fixtures/accounts.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import { run } from "./fixtures/shopRun.ts"
import { readLastSteps } from "./lastSteps.ts"
import type { Permission } from "./projectAccess.ts"

const WORKFLOW = ".github/workflows/refracto.yml"
const ORGANIZATION = { organization: "Contoso", isOpenToEveryone: true, domain: null }

const ada = {
  id: "ada",
  name: "Ada",
  email: "ada@example.com",
  accounts: accountAt("forge.example", "ada", "token-of-ada")
}

const approvedRun: RunRecord = {
  ...run,
  results: run.results.map((result) => ({ ...result, decisions: { image: "accepted", violations: null } })),
  review: {
    reviewer: { name: "Ada", email: "ada@example.com" },
    submittedAt: "2026-01-02T00:00:00.000Z",
    note: ""
  }
}

/** A run that found the pictures that someone approved before. */
const laterRun: RunRecord = {
  ...run,
  id: "2026-01-03",
  branch: "main",
  results: run.results.map((result) => ({ ...result, baseline: { image: "0", violations: {} } }))
}

interface Choices {
  /** The newest first. */
  runs?: readonly RunRecord[]
  repositories?: Partial<RepositoryList>
  files?: Readonly<Record<string, string>>
  permission?: Permission
}

async function read({ runs = [approvedRun], repositories, files, permission = { isGranted: true } }: Choices = {}) {
  const findPicture = async () => null
  const records = memoryRecords(new Map(runs.map((saved) => [saved.id, saved])))

  const host: Pick<RepositoryHost, "address" | "repositories"> = {
    address: "forge.example",
    repositories: () => repositoriesWith(files, repositories)
  }

  return readLastSteps(
    {
      address: "/projects/shop",
      repository: "ada/shop",
      folder: "apps/shop",
      host,
      access: { canReview: async () => permission },
      audience: async () => ORGANIZATION,
      briefs: briefsOf({ list: (limit, filter) => records.openRuns(limit, filter), findPicture })
    },
    ada
  )
}

it("says what is left right after someone approved the first pictures", async () => {
  expect(await read()).toEqual({
    approval: { by: "Ada", isMe: true, at: "2026-01-02T00:00:00.000Z" },
    repository: "ada/shop",
    repositoryUrl: "https://forge.example/ada/shop",
    folder: "apps/shop",
    mainBranch: "trunk",
    branch: "feature/buttons",
    pullRequest: null,
    merge: null,
    address: "/projects/shop",
    workflowFile: null,
    hasRunOnMain: false,
    requiredChecks: [],
    canRequireChecks: false,
    audience: ORGANIZATION
  })
})

it("reads the workflow, the required checks, and who can change them", async () => {
  const asked: string[][] = []

  const steps = await read({
    runs: [laterRun, approvedRun],
    files: { [WORKFLOW]: "jobs:" },
    repositories: {
      findPlace: async (path) => ({
        id: "1",
        path,
        url: "https://forge.example/ada/shop",
        mainBranch: "trunk",
        canPush: true,
        canAdminister: true
      }),
      listRequiredChecks: async (...place) => {
        asked.push(place)

        return ["shop / Result"]
      }
    }
  })

  expect(steps).toMatchObject({
    approval: { by: "Ada" },
    branch: "feature/buttons",
    workflowFile: "jobs:",
    hasRunOnMain: true,
    requiredChecks: ["shop / Result"],
    canRequireChecks: true
  })

  expect(asked).toEqual([["ada/shop", "trunk"]])
})

it("doesn’t make up who approved, or when", async () => {
  expect((await read({ runs: [laterRun] }))?.approval).toEqual({ by: null, isMe: false, at: null })
  expect((await read({ runs: [{ ...approvedRun, review: null }] }))?.approval).toMatchObject({ by: null, at: null })
})

it("knows who approved when something was left open", async () => {
  const early = { ...approvedRun, earlyApprovals: [approvedRun.review!], review: null }

  expect((await read({ runs: [early] }))?.approval).toMatchObject({ by: "Ada", isMe: true })
})

it("doesn’t count what waits because someone rejected another picture", async () => {
  const results = approvedRun.results.map((result) => ({ ...result, heldApprovals: ["image" as const] }))

  expect((await read({ runs: [{ ...approvedRun, results }] }))?.approval).toBeNull()
})

it("doesn’t take a run of a few named stories for one after the first pictures", async () => {
  const waiting = { ...run, results: run.results.map((result) => ({ ...result, baseline: null })) }
  const named = { ...waiting, id: "2026-01-04", onlyStories: ["button"] }

  expect((await read({ runs: [named, waiting] }))?.approval).toBeNull()
  expect(await read({ runs: [named] })).toBeNull()
})

it("goes on past many runs of named stories, and finds an older run on main", async () => {
  const many = (count: number, change: Partial<RunRecord>) =>
    Array.from({ length: count }, (_, index) => ({ ...run, ...change, id: `2026-02-${10 + index}` }))

  const named = many(15, { onlyStories: ["button"] })
  expect((await read({ runs: [...named, approvedRun] }))?.approval).toMatchObject({ by: "Ada" })
  expect(await read({ runs: [...many(15, {}), laterRun] })).toMatchObject({ hasRunOnMain: true })
  expect(await read({ runs: many(15, {}) })).toMatchObject({ hasRunOnMain: false })
})

it("has no approval before someone approved, and nothing without a run", async () => {
  expect((await read({ runs: [run] }))?.approval).toBeNull()
  expect(await read({ runs: [] })).toBeNull()
})

it("refuses someone who can’t review, and says why", async () => {
  const message = "You’re a viewer in this project."

  await expect(
    read({ permission: { isGranted: false, status: 403, reason: "viewer", message } })
  ).rejects.toMatchObject({ reason: "viewer", message })

  await expect(read({ permission: { isGranted: false, status: 503, message: "Try again." } })).rejects.toThrow(
    "Try again."
  )
})
