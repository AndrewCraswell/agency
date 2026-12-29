import { expect, it } from "vite-plus/test"
import { startFakeGithub } from "../../fixtures/fakeGithub.ts"
import { readGithubRun, watchGithubRun } from "./run.ts"

const event = {
  repository: { full_name: "shop/web" },
  workflow_run: {
    id: 5,
    run_attempt: 2,
    run_started_at: "2026-01-07T12:30:05Z",
    html_url: "https://github.com/shop/web/actions/runs/5",
    head_branch: "buttons",
    head_sha: "new",
    head_repository: { full_name: "shop/web", owner: { login: "shop" } },
    head_commit: { message: "Bigger buttons\n\nMore.", author: { name: "Ada", email: "ada@example.com" } }
  }
}

it("knows a run before it has results, and names it after its start and GitHub's own number", () => {
  expect(readGithubRun(event)).toEqual({
    id: "2026-01-07T12-30-05-5-2Z",
    branch: "buttons",
    commit: "new",
    title: "Bigger buttons",
    author: { name: "Ada", email: "ada@example.com" },
    startedAt: "2026-01-07T12:30:05Z",
    workflowRun: 5,
    attempt: 2,
    url: "https://github.com/shop/web/actions/runs/5"
  })
  expect(readGithubRun({ ...event, workflow_run: { ...event.workflow_run, head_commit: null } })).toMatchObject({
    title: null,
    author: null
  })
})

/** Watches the first attempt of a run that started at noon. */
async function watch() {
  const github = await startFakeGithub("shop:buttons")
  const run = { ...readGithubRun(event), attempt: 1, startedAt: "2026-01-07T12:00:00Z" }

  return { ...github, watcher: watchGithubRun(run, { ...github.api, pollMs: 5 }) }
}

it("calls a merged pull request by its own title", () => {
  const message = "Merge pull request #215 from shop/buttons\n\nBigger buttons"
  const merged = { ...event.workflow_run, head_commit: { ...event.workflow_run.head_commit, message } }

  expect(readGithubRun({ ...event, workflow_run: merged }).title).toBe("Bigger buttons")
})

it("waits for an artifact, and asks in a way that GitHub doesn't count", async () => {
  const { artifacts, trouble, watcher } = await watch()
  const found = watcher.waitForArtifact("storybook")
  await expect.poll(() => trouble.unchangedAnswers).toBeGreaterThan(3)
  artifacts.push({ name: "other", created_at: "2026-01-07T12:01:00Z" })
  artifacts.push({ name: "storybook", created_at: "2026-01-07T12:01:00Z" })

  expect(await found).toBe(true)
})

it("stops waiting when the run ends, or starts again", async () => {
  const ended = await watch()
  const missing = ended.watcher.waitForArtifact("storybook")
  Object.assign(ended.run, { status: "completed", conclusion: "cancelled" })

  expect(await missing).toBe(false)
  expect(await ended.watcher.waitForEnd()).toBe(false)

  const again = await watch()
  const end = again.watcher.waitForEnd()
  again.run.run_attempt = 2

  expect(await end).toBe(false)
})

it("takes an earlier attempt's artifact only when this attempt made none", async () => {
  const { artifacts, run, watcher } = await watch()
  artifacts.push({ name: "storybook", created_at: "2026-01-07T11:00:00Z" })
  let isFound = false

  const found = watcher.waitForArtifact("storybook").then((result) => {
    isFound = true

    return result
  })

  await new Promise((resolve) => {
    setTimeout(resolve, 100)
  })

  expect(isFound).toBe(false)

  Object.assign(run, { status: "completed", conclusion: "success" })

  expect(await found).toBe(true)
})

it("keeps waiting while GitHub has trouble, but not forever", async () => {
  const { run, trouble, watcher } = await watch()
  trouble.status = 502
  const failing = watcher.waitForEnd()

  await expect(failing).rejects.toThrow("502 (Try again later)")

  const patient = watcher.waitForEnd()
  trouble.status = 0
  Object.assign(run, { status: "completed", conclusion: "success" })

  expect(await patient).toBe(true)
})
