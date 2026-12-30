import { cp, mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { githubPullRequests } from "../adapters/github/pullRequests.ts"
import { localFiles } from "../adapters/localFiles.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { runsIn } from "../adapters/objectStorage.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { StorybookStore } from "../contracts/storybookStore.ts"
import { startFakeGithub, type FakeComment } from "../fixtures/fakeGithub.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { hashBytes } from "../hash.ts"
import { loadConfig } from "./config.ts"
import { follow, followRun } from "./follow.ts"
import { startPart } from "./partFiles.ts"

const ID = "2026-01-07T12-00-00-5-1Z"
const DASHBOARD = "https://refracto.example.com"
const LOG = "https://github.com/shop/web/actions/runs/6"
const CAPTURE_LOG = "https://github.com/shop/web/actions/runs/5"
const NOW = "2026-01-07T12:01:00Z"
const image = hashBytes("image")

const earlierComment = (): FakeComment => ({
  id: 1,
  user: { login: "github-actions[bot]" },
  body: "<!-- refracto -->\nTaking pictures of an older commit"
})

const changed = createResult({
  baseline: null,
  outcome: {
    status: "captured",
    visual: { status: "new", image, previous: null },
    accessibility: { status: "off" },
    content: null
  }
})

interface Options {
  branch?: string
  comments?: FakeComment[]
  commit?: string
  saveStorybook?: StorybookStore["save"]
  /** What an earlier try left behind. */
  hasStorybook?: boolean
  savedRun?: RunRecord
  takesForks?: boolean
  /** What the bucket refuses to do. The saves of the started run have a number. */
  refused?: "find the run" | "find the Storybook" | "save 1" | "save 2" | "save 3"
  /** Someone started it from the dashboard, which shows it already. */
  isFromDashboard?: boolean
}

/** Starts to follow a run of a pull request, in a project that keeps its runs in a bucket. */
async function startFollowing({
  branch = "buttons",
  comments = [],
  commit = "new",
  saveStorybook = () => Promise.resolve(),
  hasStorybook = false,
  savedRun,
  takesForks,
  refused,
  isFromDashboard = false
}: Options = {}) {
  const startFolder = process.cwd()
  const project = await createTemporaryFolder()
  const captured = await createTemporaryFolder()
  process.chdir(project)
  onTestFinished(() => process.chdir(startFolder))

  const github = await startFakeGithub(branch.includes(":") ? branch : `shop:${branch}`, comments)
  const runs = runsIn(memoryObjects())

  if (savedRun) {
    await runs.saveRun(savedRun)
  }

  if (isFromDashboard) {
    const run = { id: ID, project: "shop", branch, commit, title: null, author: null, startedAt: NOW }
    await runs.started.save({ ...run, isUploadingStorybook: true, hasStopped: false })
  }

  const save = vi.fn<StorybookStore["save"]>(saveStorybook)
  const downloads: string[] = []
  const ask = (what: string) => (what === refused ? Promise.reject(new Error("R2 is busy.")) : Promise.resolve())
  let saves = 0
  const addArtifact = (name: string) => github.artifacts.push({ name, created_at: NOW })
  const finish = (conclusion: string) => Object.assign(github.run, { status: "completed", conclusion })

  const following = followRun({
    config: {
      ...(await loadConfig(project)),
      project: "shop",
      reporters: [],
      records: {
        ...localFiles(),
        ...runs,
        loadRun: (id) => ask("find the run").then(() => runs.loadRun(id)),
        started: {
          ...runs.started,
          save(started) {
            saves += 1

            return ask(`save ${saves}`).then(() => runs.started.save(started))
          }
        }
      },
      storybooks: { name: "memory", save, has: () => ask("find the Storybook").then(() => hasStorybook), takesForks }
    },
    run: {
      id: ID,
      branch,
      commit,
      title: "Bigger buttons",
      author: null,
      startedAt: "2026-01-07T12:00:00Z",
      workflowRun: 5,
      attempt: 1,
      url: CAPTURE_LOG
    },
    github: { ...github.api, pollMs: 5 },
    pullRequests: githubPullRequests(github.api),
    artifactId: "shop",
    dashboardUrl: DASHBOARD,
    logUrl: LOG,
    report: () => undefined,
    async download({ name, folder }) {
      if (name.startsWith("refracto-part-")) {
        await cp(path.join(captured, "parts"), folder, { recursive: true })
      }

      downloads.push(name)
    }
  })

  async function addResults(result: typeof changed, planned = [result.key], machine = { index: 1, count: 1 }) {
    const part = await startPart(captured, machine, localFolder(path.join(captured, "images")))
    // The code of a pull request can say anything about itself.
    await part.save({ ...createRun([result]), id: "other", branch: "main", commit: "other" }, planned, null)
    addArtifact("refracto-part-0-of-shop")
  }

  // A test looks at the result later, and Node would complain until then.
  following.catch(() => undefined)

  return {
    ...github,
    downloads,
    following,
    runs,
    save,
    finish,
    addStorybook: () => addArtifact("refracto-storybook-shop"),
    addResults,
    /** Hands over the results as the other workflow does, and ends it. */
    async finishWith(this: void, result: typeof changed, planned?: string[]) {
      await addResults(result, planned)
      finish("failure")
    }
  }
}

const pullRequest = { number: 7, title: "Rounder buttons", url: "https://github.com/ada/shop/pull/7" }

it("links to the Storybook while pictures are taken, and then to the review, in the same comment", async () => {
  const { addStorybook, comments, finishWith, following, links, runs, save, statuses } = await startFollowing()
  addStorybook()
  await expect.poll(() => comments[0]?.body).toContain("Taking pictures")

  expect(comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
  expect(save).toHaveBeenCalledWith(ID, ".refracto/storybook")
  await expect
    .poll(() => statuses)
    .toEqual({ "Refracto dashboard": "pending, Taking pictures", "Refracto Storybook": "success, Ready" })
  expect(links).toEqual({
    "Refracto dashboard": `${DASHBOARD}/runs/${ID}`,
    "Refracto Storybook": `${DASHBOARD}/storybooks/${ID}/`
  })
  expect(await runs.started.load(ID)).toMatchObject({
    project: "shop",
    branch: "buttons",
    commit: "new",
    title: "Bigger buttons",
    pullRequest,
    isUploadingStorybook: false,
    hasStopped: false
  })

  await finishWith(changed)
  await following

  expect(await runs.loadRun(ID)).toMatchObject({ branch: "buttons", commit: "new", pullRequest })

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("1 of 1 story to review")
  expect(comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
  expect(statuses).toEqual({
    "Refracto dashboard": "pending, Waiting for a review",
    "Refracto Storybook": "success, Ready"
  })
  expect(await runs.loadRun(ID)).toMatchObject({ branch: "buttons", commit: "new", results: [{ key: changed.key }] })
})

it("says so when no story changed", async () => {
  const { addStorybook, comments, finishWith, following, statuses } = await startFollowing()
  addStorybook()
  await finishWith(
    createResult({
      baseline: { image, violations: {} },
      outcome: {
        status: "captured",
        visual: { status: "unchanged", image, unstable: false },
        accessibility: { status: "off" },
        content: null
      }
    })
  )
  await following

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("Nothing to review")
  expect(comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
  expect(statuses["Refracto dashboard"]).toBe("success, Nothing to review")
})

it("shows the review without waiting for a slow Storybook, and adds the link later", async () => {
  const upload = Promise.withResolvers<void>()

  const { addStorybook, comments, finishWith, following, runs, statuses } = await startFollowing({
    saveStorybook: () => upload.promise
  })

  addStorybook()
  await finishWith(changed)
  await expect.poll(() => comments[0]?.body).toContain("to review")

  expect(comments[0]?.body).not.toContain("storybook")
  await expect.poll(() => statuses).toEqual({ "Refracto dashboard": "pending, Waiting for a review" })
  expect(await runs.started.load(ID)).toMatchObject({ isUploadingStorybook: true })

  upload.resolve()
  await following

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("to review")
  expect(comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
  expect(await runs.started.load(ID)).toMatchObject({ isUploadingStorybook: false })
})

it("still shows the review when the Storybook can't be uploaded", async () => {
  const { addStorybook, comments, finishWith, following, links, statuses } = await startFollowing({
    saveStorybook: () => Promise.reject(new Error("R2 is busy."))
  })

  addStorybook()
  await expect.poll(() => statuses["Refracto Storybook"]).toBe("error, The upload failed. Open the log to see why.")

  expect(links["Refracto Storybook"]).toBe(LOG)
  expect(comments).toEqual([])

  await finishWith(changed)

  // The workflow fails, so that someone can start it again.
  await expect(following).rejects.toThrow("R2 is busy.")
  expect(comments[0]?.body).toContain("to review")
  expect(comments[0]?.body).not.toContain("storybook")
})

it("shows the review as soon as the results are there, although the other workflow goes on", async () => {
  const { addResults, addStorybook, comments, following, run } = await startFollowing()
  addStorybook()
  await addResults(changed)
  await following

  expect(run.status).toBe("in_progress")
  expect(comments[0]?.body).toContain("to review")
})

it("waits for the other machines when several share the stories", async () => {
  const { addResults, addStorybook, downloads, finish, following, runs } = await startFollowing()
  const other = { ...changed, key: "card/default", storyId: "card" }
  const planned = [changed.key, other.key]
  addStorybook()
  await addResults(changed, planned, { index: 1, count: 2 })
  await expect.poll(() => downloads).toContain("refracto-part-*-of-shop")
  await addResults(other, planned, { index: 2, count: 2 })
  finish("failure")
  await following

  expect((await runs.loadRun(ID))?.results).toHaveLength(2)
})

it("leaves the pull request to the newer push when that one stops the run", async () => {
  const comments = [earlierComment()]
  const { addStorybook, finish, following, runs, statuses } = await startFollowing({ comments, commit: "old" })
  addStorybook()
  await expect.poll(() => Object.keys(statuses)).toHaveLength(2)
  finish("cancelled")
  await following

  expect(comments).toEqual([earlierComment()])
  expect(statuses["Refracto dashboard"]).toBe("error, This run didn’t finish")
  expect(await runs.started.load(ID)).toMatchObject({ hasStopped: true })
  expect(await runs.loadRun(ID)).toBeNull()
})

it("says that a run stopped without results, and links to its log", async () => {
  const { addStorybook, comments, finish, following, links } = await startFollowing()
  addStorybook()
  await expect.poll(() => comments).toHaveLength(1)
  finish("failure")
  await following

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("This run didn’t finish")
  expect(comments[0]?.body).toContain(CAPTURE_LOG)
  expect(links["Refracto dashboard"]).toBe(CAPTURE_LOG)
})

it.each([
  { conclusion: "failure", text: "This run didn’t finish" },
  { conclusion: "success", text: "Nothing to review" }
])("only changes an older comment when there is no Storybook ($conclusion)", async ({ conclusion, text }) => {
  const quiet = await startFollowing()
  quiet.finish(conclusion)
  await quiet.following

  expect([quiet.comments, quiet.statuses]).toEqual([[], {}])
  expect(await quiet.runs.started.load(ID)).toBeNull()

  const comments = [earlierComment()]
  const updating = await startFollowing({ comments })
  updating.finish(conclusion)
  await updating.following

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain(text)
  expect(comments[0]?.body).not.toContain(`/runs/${ID}`)
})

it.each(["cancelled", "success"])(
  "stops waiting for a run from the dashboard without results (%s)",
  async (conclusion) => {
    const { finish, following, runs } = await startFollowing({ isFromDashboard: true })
    finish(conclusion)
    await following

    expect(await runs.started.load(ID)).toMatchObject({ isUploadingStorybook: false, hasStopped: true })
  }
)

it("never publishes the Storybook of a fork", async () => {
  const { addStorybook, comments, finishWith, following, runs, save, statuses } = await startFollowing({
    branch: "ada:buttons"
  })

  addStorybook()
  await expect.poll(() => statuses).toEqual({ "Refracto dashboard": "pending, Taking pictures" })

  expect(await runs.started.load(ID)).toMatchObject({ isUploadingStorybook: false })

  await finishWith(changed)
  await following

  expect(save).not.toHaveBeenCalled()
  expect(statuses).toEqual({ "Refracto dashboard": "pending, Waiting for a review" })
  expect(comments[0]?.body).toContain("push them to the fork")
  expect(comments[0]?.body).not.toContain("storybook")
})

it("publishes the Storybook of a fork when each run has an address of its own", async () => {
  const { addStorybook, comments, finish, following, save } = await startFollowing({
    branch: "ada:buttons",
    takesForks: true
  })

  addStorybook()
  await expect.poll(() => comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
  finish("cancelled")
  await following

  expect(save).toHaveBeenCalledOnce()
})

it("reports results that it can't save, and keeps the reason in its own log", async () => {
  const { addStorybook, comments, finishWith, following, links, runs, statuses } = await startFollowing()
  addStorybook()
  await finishWith(changed, [changed.key, "card/default"])

  await expect(following).rejects.toThrow("some stories are missing")
  expect(statuses["Refracto dashboard"]).toBe("error, Refracto couldn’t save this run. Open the log to see why.")
  expect(links["Refracto dashboard"]).toBe(LOG)
  expect(comments[0]?.body).toContain("This run didn’t finish")
  expect(comments[0]?.body).not.toContain("some stories are missing")
  expect(await runs.started.load(ID)).toMatchObject({ hasStopped: true })
})

const withManyAreas = createResult({
  outcome: {
    status: "captured",
    visual: {
      status: "changed",
      image,
      baseline: image,
      unstable: false,
      comparison: {
        status: "different",
        differentPixels: 1,
        totalPixels: 100,
        sizeChanged: false,
        areas: Array.from({ length: 130_000 }, () => [1, 2, 3, 4] as const),
        diffImage: image
      }
    },
    accessibility: { status: "off" },
    content: null
  }
})

it.each([
  ["a long text", { ...changed, title: "x".repeat(5_600_000) }, "11.2"],
  ["a short text that needs much memory", { ...withManyAreas, baseline: null }, "11.4"]
])("refuses results that are too large for the dashboard: %s", async (_, result, size) => {
  const { addStorybook, finishWith, following, runs } = await startFollowing()
  addStorybook()
  await finishWith(result)

  await expect(following).rejects.toThrow(`They need ${size} MB of memory, and it takes 11.0 MB`)
  expect(await runs.loadRun(ID)).toBeNull()
})

it("goes on where an earlier try stopped, and keeps the run with its reviews", async () => {
  const savedRun = { ...createRun([changed]), id: ID, title: "Reviewed" }
  const { comments, following, runs, save, statuses } = await startFollowing({ hasStorybook: true, savedRun })
  await following

  expect(save).not.toHaveBeenCalled()
  expect(await runs.loadRun(ID)).toEqual(savedRun)
  expect(statuses).toEqual({
    "Refracto dashboard": "pending, Waiting for a review",
    "Refracto Storybook": "success, Ready"
  })
  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
})

it("only uploads the Storybook when that is what failed before", async () => {
  const savedRun = { ...createRun([changed]), id: ID }
  const { comments, following, save } = await startFollowing({ savedRun })
  await following

  expect(save).toHaveBeenCalledOnce()
  expect(comments[0]?.body).toContain(`${DASHBOARD}/storybooks/${ID}/`)
})

it.each(["find the run", "find the Storybook", "save 1"] as const)(
  "says on the pull request when the bucket fails before the run is followed (%s)",
  async (refused) => {
    const { addStorybook, comments, following, links, statuses } = await startFollowing({ refused })
    addStorybook()

    await expect(following).rejects.toThrow("R2 is busy.")
    expect(statuses).toEqual({
      "Refracto dashboard": "error, Refracto couldn’t save this run. Open the log to see why."
    })
    expect(links["Refracto dashboard"]).toBe(LOG)
    expect(comments).toEqual([])
  }
)

it("still offers the review when only the progress can't be saved, and links to the log", async () => {
  const { addStorybook, comments, finishWith, following, links, runs, statuses } = await startFollowing({
    refused: "save 2"
  })

  addStorybook()
  await expect.poll(() => comments[0]?.body).toContain("Taking pictures")
  await finishWith(changed)

  await expect(following).rejects.toThrow("R2 is busy.")
  expect(statuses).toEqual({
    "Refracto dashboard": "error, Refracto couldn’t save everything. Open the log to see why.",
    "Refracto Storybook": "success, Ready"
  })
  expect(links["Refracto dashboard"]).toBe(LOG)
  expect(comments[0]?.body).toContain("to review")
  expect(await runs.loadRun(ID)).not.toBeNull()
})

it("links to its own log when it can't save that a run stopped", async () => {
  const { addStorybook, comments, finish, following, links, statuses } = await startFollowing({ refused: "save 3" })
  addStorybook()
  await expect.poll(() => comments).toHaveLength(1)
  finish("failure")

  await expect(following).rejects.toThrow("R2 is busy.")
  expect(statuses["Refracto dashboard"]).toBe("error, Refracto couldn’t save this run. Open the log to see why.")
  expect(links["Refracto dashboard"]).toBe(LOG)
})

it.each([
  { address: DASHBOARD, status: "Refracto dashboard" },
  { address: `${DASHBOARD}/projects/shop1`, status: "Refracto dashboard (apps/shop)" }
])("says as $status when the config can't open the storage", async ({ address, status }) => {
  const github = await startFakeGithub("shop:buttons")
  const startFolder = process.cwd()
  const workspace = await createTemporaryFolder()
  const project = path.join(workspace, "apps", "shop")
  await mkdir(project, { recursive: true })
  process.chdir(project)
  onTestFinished(() => process.chdir(startFolder))
  onTestFinished(() => void vi.unstubAllEnvs())

  const run = {
    id: 5,
    run_attempt: 1,
    run_started_at: "2026-01-07T12:00:00Z",
    html_url: CAPTURE_LOG,
    head_branch: "buttons",
    head_sha: "new",
    head_repository: { full_name: "shop/web", owner: { login: "shop" } },
    head_commit: null
  }

  await writeFile("event.json", JSON.stringify({ repository: { full_name: "shop/web" }, workflow_run: run }))
  await writeFile("refracto.config.mjs", `throw new Error("R2_SECRET_ACCESS_KEY is missing.")`)

  const environment = {
    GITHUB_API_URL: github.api.apiUrl,
    GITHUB_EVENT_PATH: path.join(project, "event.json"),
    GITHUB_REPOSITORY: "shop/web",
    GITHUB_RUN_ID: "6",
    GITHUB_SERVER_URL: "https://github.com",
    GITHUB_TOKEN: "token",
    GITHUB_WORKSPACE: workspace,
    REFRACTO_ADDRESS: address
  }

  Object.entries(environment).forEach(([name, value]) => vi.stubEnv(name, value))

  await expect(follow(() => undefined)).rejects.toThrow("R2_SECRET_ACCESS_KEY is missing.")
  expect(github.statuses).toEqual({ [status]: "error, Refracto couldn’t save this run. Open the log to see why." })
  expect(github.links[status]).toBe(LOG)
})
