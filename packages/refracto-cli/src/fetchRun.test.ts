import { cp, mkdir, readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { localFolder } from "@better-apps/refracto/adapters/localFolder"
import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { writeBlob } from "@better-apps/refracto/engine/blobs"
import { initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { fetchRun } from "@better-apps/refracto/project/fetchRun"
import { startPart } from "@better-apps/refracto/project/partFiles"
import { sliceRun } from "@better-apps/refracto/slicedRun"
import { PNG } from "pngjs"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { testPng } from "./fixtures/testPng.ts"
import { reportOtherRun, type StatusFlags } from "./status.ts"

const COMMIT = "9b1f0c4e7a52d83f6e0b9c7d15a4f2836bd07e91"
const STARTED = "2026-01-07T12:00:00Z"
const SAVED = "2026-01-07T12:05:00Z"
const PICTURES = ".refracto/cache/pull-request-12"

const pullRequest = {
  url: "https://github.com/acme/web/pull/12",
  headRefName: "bigger-buttons",
  headRefOid: COMMIT,
  isCrossRepository: false,
  headRepositoryOwner: { login: "acme" }
}

const finished = { id: 5, status: "completed", run_started_at: STARTED }
const saved = { expired: false, created_at: SAVED }
const startFolder = process.cwd()
let project = ""

beforeEach(async () => {
  const repository = await createTemporaryFolder()
  project = path.join(repository, "apps", "shop")
  await mkdir(project, { recursive: true })
  initTestRepository(repository)
  process.chdir(project)
})

afterEach(() => process.chdir(startFolder))

/** Stands in for the GitHub CLI. Each workflow run has the artifacts that are listed under its number. */
function createGithub({
  details = pullRequest,
  runs = [finished],
  artifacts = { 5: [saved] }
}: {
  details?: typeof pullRequest
  runs?: readonly (typeof finished)[]
  artifacts?: Record<number, readonly (typeof saved)[]>
} = {}) {
  const captured = createTemporaryFolder()
  const downloads: object[] = []

  function answer(address: string) {
    const [, id] = /\/runs\/(\d+)\/artifacts\?name=refracto-part-0-of-apps-shop$/.exec(address) ?? []

    if (id) {
      return { artifacts: artifacts[Number(id)] ?? [] }
    }

    return address === `repos/acme/web/actions/runs?head_sha=${COMMIT}&per_page=100` ? { workflow_runs: runs } : null
  }

  return {
    downloads,
    async ask(args: readonly string[]) {
      const content = args[0] === "pr" && args[2] === "12" ? details : answer(args.at(-1)!)

      return { code: content ? 0 : 1, output: content ? JSON.stringify(content) : "not found" }
    },
    async download({ folder, ...request }: { folder: string }) {
      downloads.push(request)
      await cp(path.join(await captured, "parts"), folder, { recursive: true })
    },
    /** Saves what a machine of the workflow saves, after it compared the story with a picture from its own cache. */
    async capture(results: readonly StoryResult[], count = 1) {
      const machine = localFolder(path.join(await captured, "images"))
      const part = await startPart(await captured, { index: 1, count }, machine)
      // The code of a pull request can say anything about itself.
      const run = { ...createRun(results), branch: "main", commit: "other" }

      await part.save(
        sliceRun(run),
        results.map(({ key }) => key),
        null
      )
    },
    saveImage: async (content: string) => writeBlob(localFolder(path.join(await captured, "images")), testPng(content))
  }
}

type FakeGithub = ReturnType<typeof createGithub>

async function createChange(github: FakeGithub, storyId = "button--primary"): Promise<StoryResult> {
  const [baseline, image] = await Promise.all(["before", "after"].map(github.saveImage))

  return createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: { image: baseline!, violations: {} },
    outcome: {
      status: "captured",
      visual: {
        status: "changed",
        image: image!,
        baseline: baseline!,
        comparison: {
          status: "different",
          differentPixels: 5,
          totalPixels: 100,
          sizeChanged: false,
          areas: [[0, 0, 5, 1]]
        },
        unstable: false
      },
      accessibility: { status: "off" },
      content: null
    }
  })
}

async function fetchFrom(github: FakeGithub, flags: StatusFlags = {}) {
  const write = vi.spyOn(process.stdout, "write").mockClear().mockReturnValue(true)

  try {
    const code = await fetchRun(
      12,
      ({ run, ...places }) =>
        reportOtherRun(
          { run, places, options: " --run 12", decideOptions: null, newestOptions: null, dashboard: null },
          flags
        ),
      github
    )

    const output = write.mock.calls.map(([text]) => String(text)).join("")

    return { code, output: stripVTControlCharacters(output) }
  } finally {
    write.mockRestore()
  }
}

it("prints how the pull request stands, with the approved pictures next to the new ones", async () => {
  const github = createGithub()
  await github.capture([await createChange(github)])
  const { code, output } = await fetchFrom(github, { json: true })
  const story = `${PICTURES}/button--primary/default`

  expect(JSON.parse(output)).toMatchObject({
    branch: "bigger-buttons",
    commit: COMMIT,
    passed: false,
    left: 1,
    stories: [
      {
        id: "button--primary",
        status: ["changed"],
        share: 0.05,
        before: `${story}/before.png`,
        after: `${story}/after.png`,
        difference: `${story}/difference.png`
      }
    ]
  })
  expect(code).toBe(1)
  expect(github.downloads).toEqual([
    { repository: "github.com/acme/web", workflowRun: 5, name: "refracto-part-*-of-apps-shop" }
  ])
  expect(await readFile(`${story}/before.png`)).toEqual(testPng("before"))
  expect(await readFile(`${story}/after.png`)).toEqual(testPng("after"))
  const diff = PNG.sync.read(await readFile(`${story}/difference.png`))
  expect([...diff.data.subarray(0, 4)]).toEqual([255, 0, 0, 255])
})

it("keeps the run out of the runs that someone can approve, and git away from the pictures", async () => {
  const github = createGithub()
  await github.capture([await createChange(github)])
  const { output } = await fetchFrom(github)

  expect(output).toContain("1 changed")
  expect(output).toContain(`The pictures are in ${PICTURES}.`)
  expect(output).not.toContain("refracto review")
  expect((await readdir(".refracto")).toSorted()).toEqual([".gitignore", "cache"])
  expect(await readFile(".refracto/.gitignore", "utf8")).toContain("cache/")
  expect(await readdir(".refracto/cache")).toEqual(["pull-request-12"])
})

it("replaces the pictures of an earlier commit, but only once there are new ones", async () => {
  const github = createGithub()
  await github.capture([await createChange(github)])
  await fetchFrom(github)

  await expect(fetchFrom(createGithub({ artifacts: {} }))).rejects.toThrow("GitHub has no pictures")
  expect(await readdir(PICTURES)).toEqual(["button--primary"])

  await github.capture([await createChange(github, "card--default")])
  await fetchFrom(github)

  expect(await readdir(PICTURES)).toEqual(["card--default"])
})

it("takes the newest run that has pictures, and says whose fork it is from", async () => {
  const github = createGithub({
    details: { ...pullRequest, headRefName: "main", isCrossRepository: true, headRepositoryOwner: { login: "ada" } },
    runs: [finished, { ...finished, id: 7, run_started_at: "2026-01-07T14:00:00Z" }, { ...finished, id: 6 }],
    artifacts: { 5: [saved], 7: [saved] }
  })

  await github.capture([])
  const { code, output } = await fetchFrom(github, { json: true })

  expect(github.downloads).toMatchObject([{ workflowRun: 7 }])
  expect(JSON.parse(output)).toMatchObject({ branch: "ada:main", passed: true, stories: [] })
  expect(code).toBe(0)
})

it("waits for new pictures while a run is busy, and says when GitHub has deleted them", async () => {
  const busy = { ...finished, status: "in_progress" }
  const fromEarlierAttempt = { ...saved, created_at: "2026-01-07T11:00:00Z" }

  await expect(fetchFrom(createGithub({ runs: [busy], artifacts: { 5: [fromEarlierAttempt] } }))).rejects.toThrow(
    "Try again when its checks have finished."
  )
  await expect(fetchFrom(createGithub({ artifacts: { 5: [{ ...saved, expired: true }] } }))).rejects.toThrow(
    "GitHub has deleted the pictures of the newest commit of pull request 12 (9b1f0c4)"
  )

  const github = createGithub({ runs: [busy] })
  await github.capture([], 2)

  await expect(fetchFrom(github)).rejects.toMatchObject({
    code: "runNotFinished",
    message: expect.stringContaining("Try again when its checks have finished."),
    next: "refracto status --run 12"
  })
})

it("says which machines are missing once the run has ended", async () => {
  const github = createGithub()
  await github.capture([], 2)

  await expect(fetchFrom(github)).rejects.toThrow("these parts of 2 are missing: 2")
  expect(await readdir(".refracto/cache")).toEqual([])
})

it("doesn't let a pull request write outside of its folder", async () => {
  const github = createGithub()
  await github.capture([await createChange(github, "../../../../outside")])

  await expect(fetchFrom(github)).rejects.toThrow("leads to another folder")
  expect(await readdir(path.dirname(project))).toEqual(["shop"])
})

it("passes on what the GitHub CLI says when it can't help", async () => {
  const ask = async () => ({ code: 4, output: "To get started with GitHub CLI, please run:  gh auth login\n" })

  await expect(fetchRun(12, async () => undefined, { ask })).rejects.toThrow(
    /please run: {2}gh auth login[^]*Check that `gh` is installed/
  )
})
