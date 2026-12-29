import type { RunAgainResult, SetupPullRequest, StartRunResult } from "@better-apps/refracto/review/model"
import { NotStartedError } from "@better-apps/refracto/review/notStartedError"
import { expect, it } from "vite-plus/test"
import { prepareProject } from "./fixtures/dashboard.ts"
import { createOrganization } from "./fixtures/organization.ts"
import { allowStarting, runAgain, startRun } from "./startRun.ts"

const PULL_REQUEST = { title: "Let people start Refracto by hand", number: 7, url: "https://github.com/contoso/shop/7" }
const OLD_RUN = "2026-03-02T10-00-00-5123-1Z"
const NEW_RUN = "2026-03-02T11-00-00-5124-1Z"

interface FakeService {
  /** What it answers next. */
  start: StartRunResult
  again: RunAgainResult | Error
  setup: SetupPullRequest
  /** What it was asked to do. */
  asked: string[]
}

/** A repository with two branches, behind the addresses and the checks of the real server. */
async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()

  const service: FakeService = {
    start: { kind: "started", runId: NEW_RUN },
    again: { kind: "started", runId: NEW_RUN },
    setup: { kind: "opened", pullRequest: PULL_REQUEST },
    asked: []
  }

  const branches = ["main", "buttons"].map((name) => ({
    name,
    isMain: name === "main",
    title: `Work on ${name}`,
    author: null,
    committedAt: "2026-03-02T10:00:00Z"
  }))

  dashboard.source = {
    ...createOrganization().source,
    findBranches: async (text) => branches.filter(({ name }) => name.includes(text)),
    async startRun(branch) {
      service.asked.push(`start ${branch}`)

      return service.start
    },
    async openStartPullRequest() {
      service.asked.push("open")

      return service.setup
    },
    async runAgain(id) {
      service.asked.push(`again ${id}`)

      if (service.again instanceof Error) {
        throw service.again
      }

      return service.again
    }
  }

  const read = async (command: () => Promise<void>) => {
    clearOutput()
    await command()

    return readOutput()
  }

  return { dashboard, keys, read, service }
}

it("starts a run of the branch that is checked out, or of the one that someone names", async () => {
  const { dashboard, keys, read, service } = await prepare()

  const text = await read(() => startRun(undefined, {}, keys))

  expect(text).toContain("Started a run of main")
  expect(text).toContain("Work on main")
  expect(text).toContain("refracto runs --branch main")

  expect(JSON.parse(await read(() => startRun("buttons", { json: true }, keys)))).toEqual({
    project: { id: "shop", name: "Shop" },
    run: { id: NEW_RUN, address: `${dashboard.address}/projects/shop/runs/${NEW_RUN}` }
  })
  expect(service.asked).toEqual(["start main", "start buttons"])
})

it("doesn't guess the branch of another project", async () => {
  const { keys, service } = await prepare()

  await expect(startRun(undefined, { project: "shop" }, keys)).rejects.toMatchObject({ code: "valueNeeded" })
  expect(service.asked).toEqual([])
})

it("starts nothing for a branch that isn't there, or that has a run going", async () => {
  const { dashboard, keys, service } = await prepare()

  await expect(startRun("icons", {}, keys)).rejects.toMatchObject({ code: "branchNotFound" })

  dashboard.lists.set("/projects/shop/api/runs?limit=1&branch=buttons&state=capturing", [
    {
      id: OLD_RUN,
      title: "Work on buttons",
      branch: "buttons",
      pullRequest: null,
      commit: { id: null },
      author: null,
      outcome: "capturing",
      startedAt: "2026-03-02T10:00:00Z",
      counts: { changed: 0, approved: 0, rejected: 0, open: 0 }
    }
  ])

  await expect(startRun("buttons", {}, keys)).rejects.toMatchObject({
    code: "runNotFinished",
    next: "refracto runs --branch buttons"
  })
  expect(service.asked).toEqual([])
})

it("says what has to happen before a run can start", async () => {
  const { keys, service } = await prepare()
  const start = () => startRun("buttons", {}, keys)

  service.start = { kind: "needsTrigger", pullRequest: null }
  await expect(start()).rejects.toMatchObject({ code: "notStarted", next: "refracto runs start --set-up" })

  service.start = { kind: "needsTrigger", pullRequest: PULL_REQUEST }
  await expect(start()).rejects.toMatchObject({
    code: "notStarted",
    message: `You can start runs once #7 is merged: ${PULL_REQUEST.url}`
  })

  service.start = { kind: "outdatedBranch", mainBranch: "trunk" }
  await expect(start()).rejects.toThrow("buttons has an older workflow. Merge trunk into it first.")

  service.start = { kind: "notAllowed", settingsUrl: "https://github.com/settings" }
  await expect(start()).rejects.toMatchObject({
    code: "notAllowed",
    message: "An admin of the repository has to allow this first: https://github.com/settings"
  })
})

it("opens the pull request that lets people start runs, and starts none", async () => {
  const { keys, read, service } = await prepare()

  expect(await read(() => allowStarting({}, keys))).toContain(PULL_REQUEST.url)
  expect(JSON.parse(await read(() => allowStarting({ json: true }, keys)))).toMatchObject({
    pullRequest: { number: 7, url: PULL_REQUEST.url }
  })
  expect(service.asked).toEqual(["open", "open"])

  service.setup = { kind: "branchRefused" }
  await expect(allowStarting({}, keys)).rejects.toMatchObject({ code: "notAllowed", next: null })
})

it("starts a run again", async () => {
  const { dashboard, keys, read, service } = await prepare()

  expect(await read(() => runAgain(OLD_RUN, {}, keys))).toContain("Started the run again")

  const address = `${dashboard.address}/projects/shop/runs/${OLD_RUN}`
  expect(JSON.parse(await read(() => runAgain(address, { json: true }, keys)))).toMatchObject({ run: { id: NEW_RUN } })
  expect(service.asked).toEqual([`again ${OLD_RUN}`, `again ${OLD_RUN}`])

  service.again = new NotStartedError("This run is still going.")
  await expect(runAgain(OLD_RUN, {}, keys)).rejects.toMatchObject({
    code: "notStarted",
    message: "This run is still going."
  })

  service.again = { kind: "notAllowed", settingsUrl: null }
  await expect(runAgain(OLD_RUN, {}, keys)).rejects.toMatchObject({ code: "notAllowed" })
})
