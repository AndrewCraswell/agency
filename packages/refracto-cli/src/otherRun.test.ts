import { readFile, realpath } from "node:fs/promises"
import path from "node:path"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { PNG } from "pngjs"
import { expect, it, onTestFinished } from "vite-plus/test"
import { createKeyStore, prepareProject } from "./fixtures/dashboard.ts"
import { readOtherRun, type OtherRunFlags } from "./otherRun.ts"
import { savePictures } from "./pictures.ts"
import { show } from "./show.ts"
import type { KeyStore } from "./signIn/keyStore.ts"
import { reportOtherRun, type StatusFlags } from "./status.ts"

const API = "/projects/shop/api"
const NEWEST = `${API}/runs?limit=1`
const picture = PNG.sync.write(new PNG({ width: 4, height: 2 }))

const added = createResult({
  key: "button--primary/default",
  storyId: "button--primary",
  baseline: null,
  outcome: {
    status: "captured",
    visual: { status: "new", image: hashBytes(picture), previous: null },
    accessibility: { status: "off" },
    content: null
  }
})

const saved: RunRecord = {
  ...createRun([added]),
  id: "run-142",
  branch: "buttons",
  pullRequest: { number: 142, url: "https://github.com/contoso/shop/pull/142", title: "New buttons" }
}

const listed = (id: string, outcome = "review") => ({
  id,
  outcome,
  title: "New buttons",
  branch: "buttons",
  pullRequest: null,
  commit: { id: null },
  author: null,
  startedAt: saved.startedAt,
  counts: { changed: 1, approved: 0, rejected: 0, open: 1 }
})

const statusOfRun = ({ json, all, ...flags }: OtherRunFlags & StatusFlags, keys: KeyStore) =>
  readOtherRun(flags, (other) => reportOtherRun(other, { json, all }), keys)

async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  // Copies of pictures go into the folder that the command runs in.
  const before = process.cwd()
  const folder = await realpath(before)
  const start = import.meta.dirname
  process.chdir(folder)
  onTestFinished(() => process.chdir(start))

  dashboard.answers.set(`${API}/runs/run-142/record`, {
    body: { run: saved, mine: null, outcome: "review", replacedBy: null, reviewers: [] }
  })
  dashboard.answers.set(`${API}/pictures/${hashBytes(picture)}`, { body: picture })

  const read = async (flags: OtherRunFlags & StatusFlags) => {
    clearOutput()
    const code = await statusOfRun(flags, keys)

    return { code, text: readOutput() }
  }

  return { dashboard, folder, keys, read, readOutput, clearOutput }
}

it("says how the run of a pull request stands, and where to review it", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${NEWEST}&pullRequest=142`, [listed("run-142")])

  const { code, text } = await read({ run: "142" })

  expect(code).toBe(1)
  expect(text).toContain("1 new")
  expect(text).toContain(`Review it in the dashboard: ${dashboard.address}/projects/shop/runs/run-142`)
  // This command can't decide on a run of the dashboard yet.
  expect(text).not.toContain("refracto review")
})

it("gives a script the pictures and the address of each story", async () => {
  const { dashboard, folder, read } = await prepare()
  dashboard.lists.set("/api/projects?text=shop", [
    { name: "Contoso", projects: [{ id: "shop", name: "Shop", folder: "" }], teams: [] }
  ])
  const { code, text } = await read({ run: `${dashboard.address}/projects/shop/runs/run-142`, json: true })
  const address = `${dashboard.address}/projects/shop/runs/run-142`
  const after = ".refracto/cache/run-run-142/button--primary/default/after.png"

  expect(code).toBe(1)
  expect(JSON.parse(text)).toMatchObject({
    id: "run-142",
    state: "review",
    pullRequest: { number: 142 },
    replacedBy: null,
    address,
    passed: false,
    stories: [{ id: "button--primary", status: ["new"], before: null, after, review: `${address}/button--primary` }]
  })
  expect(await readFile(path.join(folder, after))).toEqual(picture)
  expect(await readFile(path.join(folder, ".refracto", ".gitignore"), "utf8")).toContain("cache/")
})

it("takes a branch, a commit, or the newest run of a project", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${NEWEST}&branch=buttons`, [listed("run-142")])
  dashboard.lists.set(`${NEWEST}&branch=9b1f0c4`, [])
  dashboard.lists.set(`${NEWEST}&commit=9b1f0c4`, [listed("run-142")])
  dashboard.lists.set(NEWEST, [listed("run-142")])
  dashboard.lists.set("/api/projects?text=Shop", [
    { name: "Contoso", projects: [{ id: "shop", name: "Shop", folder: "" }], teams: [] }
  ])

  for (const flags of [{ run: "buttons" }, { run: "9b1f0c4" }, { project: "Shop" }]) {
    expect((await read(flags)).text).toContain("1 new")
  }
})

it("points to the run that replaced this one", async () => {
  const { dashboard, read } = await prepare()
  dashboard.answers.set(`${API}/runs/run-142/record`, {
    body: { run: saved, mine: null, outcome: "replaced", replacedBy: "run-150", reviewers: [] }
  })
  dashboard.lists.set(`${NEWEST}&branch=buttons`, [listed("run-142")])

  const { text } = await read({ run: "buttons" })
  expect(text).toContain("A newer run of this branch replaced this one.")
  expect(text).toContain("refracto status --run run-150")
  expect(text).not.toContain("--project")

  dashboard.lists.set("/api/projects?text=shop", [
    { name: "Contoso", projects: [{ id: "shop", name: "Shop", folder: "" }], teams: [] }
  ])

  // Someone can open an address outside of the project's folder, where the ID alone wouldn't be enough.
  const opened = await read({ run: `${dashboard.address}/projects/shop/runs/run-142` })
  expect(opened.text).toContain("refracto status --run run-150 --project shop")
})

it("takes the newest run of a branch, even while an older one still takes pictures", async () => {
  const { dashboard, read } = await prepare()
  const older = { ...listed("run-141", "capturing"), startedAt: "2020-01-01T10:00:00Z" }
  dashboard.lists.set(`${NEWEST}&branch=buttons`, [older, listed("run-142")])

  expect((await read({ run: "buttons" })).text).toContain("runs/run-142")
})

it("asks for no review once the pull request is merged or closed", async () => {
  const { dashboard, read } = await prepare()
  dashboard.answers.set(`${API}/runs/run-142/record`, {
    body: { run: saved, mine: null, outcome: "closed", replacedBy: null, reviewers: [] }
  })
  dashboard.lists.set(`${NEWEST}&branch=buttons`, [listed("run-142")])

  const { text } = await read({ run: "buttons" })
  expect(text).toContain("Its pull request was merged or closed, so nobody has to review it anymore.")
  expect(text).toContain("See it in the dashboard: ")
  expect(text).not.toContain("Review it")
})

it("says when there is nothing to show yet", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${NEWEST}&branch=new`, [listed("run-151", "capturing")])
  dashboard.answers.set(`${API}/runs/run-151/record`, {
    body: { run: null, mine: null, outcome: "capturing", replacedBy: null, reviewers: [] }
  })
  await expect(read({ run: "new" })).rejects.toMatchObject({ code: "runNotFinished" })

  dashboard.lists.set(`${NEWEST}&pullRequest=7`, [])
  await expect(read({ run: "7" })).rejects.toMatchObject({ code: "noRun", message: "The dashboard has no run of #7." })
})

it("never lets the ID of a run lead to another folder", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${NEWEST}&branch=buttons`, [listed("run-142")])
  dashboard.answers.set(`${API}/runs/run-142/record`, {
    body: { run: { ...saved, id: "/../../elsewhere" }, mine: null, outcome: "review", replacedBy: null, reviewers: [] }
  })

  await expect(read({ run: "buttons", json: true })).rejects.toMatchObject({ code: "dashboardNotAnswering" })
})

it("only leaves the dashboard out for a pull request, because GitHub has the pictures of those", async () => {
  await prepare()
  const { keys } = createKeyStore()

  await expect(statusOfRun({ run: "buttons" }, keys)).rejects.toMatchObject({ code: "signInNeeded" })
  await expect(statusOfRun({ run: "142", project: "Shop" }, keys)).rejects.toMatchObject({ code: "signInNeeded" })
  // This one gets as far as the project's own Refracto, which this folder doesn't have.
  await expect(statusOfRun({ run: "142" }, keys)).rejects.not.toMatchObject({ code: "signInNeeded" })
})

it("shows one story of such a run, and suggests to decide on exactly this run", async () => {
  const { dashboard, keys, readOutput, clearOutput } = await prepare()
  const project = "shop"
  dashboard.lists.set("/api/projects?text=shop", [
    { name: "Contoso", projects: [{ id: "shop", name: "Shop", folder: "" }], teams: [] }
  ])

  dashboard.lists.set(`${NEWEST}&branch=buttons`, [listed("run-142")])
  expect(await show("button--primary", { run: "buttons", project }, keys)).toBe(1)
  const text = readOutput()
  expect(text).toContain(`${dashboard.address}/projects/shop/runs/run-142/button--primary`)
  expect(text).toContain("refracto approve button--primary --run run-142 --project shop")
  expect(text).not.toContain("refracto open")

  clearOutput()
  await show("button--primary", { run: "buttons", project, json: true }, keys)
  expect(JSON.parse(readOutput())).toMatchObject({
    run: { id: "run-142", state: "review", pullRequest: { number: 142 } },
    pictures: [{ after: ".refracto/cache/run-run-142/button--primary/default/after.png" }]
  })

  await expect(show("button--primry", { run: "buttons", project }, keys)).rejects.toMatchObject({
    code: "storyNotFound",
    next: "refracto status --run buttons --project shop --json"
  })
})

it("saves the pictures that changed", async () => {
  const { dashboard, folder, keys, readOutput, clearOutput } = await prepare()
  dashboard.lists.set(`${NEWEST}&branch=buttons`, [listed("run-142")])
  const after = ".refracto/cache/run-run-142/button--primary/default/after.png"

  await savePictures([], { run: "buttons" }, keys)
  expect(readOutput()).toContain("1 picture in .refracto/cache/run-run-142")
  expect(await readFile(path.join(folder, after))).toEqual(picture)

  clearOutput()
  await savePictures(["button--primary"], { run: "buttons", json: true }, keys)
  expect(JSON.parse(readOutput())).toMatchObject({
    folder: ".refracto/cache/run-run-142",
    pictures: [{ id: "button--primary", mode: "default", before: null, after, difference: null }]
  })
})
