import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { expect, it, vi } from "vite-plus/test"
import { prepareProject } from "./fixtures/dashboard.ts"
import type { openExternally } from "./openExternally.ts"
import { openPage, type OpenFlags } from "./openPage.ts"

const API = "/projects/shop/api"

const added: StoryResult["outcome"] = {
  status: "captured",
  visual: { status: "new", image: "a".repeat(64), previous: null },
  accessibility: { status: "off" },
  content: null
}

const run = {
  ...createRun([
    createResult({ key: "button--primary/default", storyId: "button--primary", outcome: added }),
    createResult({ key: "card--default/default", storyId: "card--default" })
  ]),
  id: "run-142"
}

const listed = {
  id: run.id,
  outcome: "review",
  title: "New buttons",
  branch: "buttons",
  pullRequest: null,
  commit: { id: null },
  author: null,
  startedAt: run.startedAt,
  counts: { changed: 1, approved: 0, rejected: 0, open: 1 }
}

async function prepare(storybook: Readonly<Record<string, string>> = { state: "missing" }) {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const openBrowser = vi.fn<typeof openExternally>()
  dashboard.lists.set(`${API}/runs?limit=1&pullRequest=142`, [listed])
  dashboard.lists.set(`${API}/runs?limit=1`, [listed])
  dashboard.lists.set("/api/projects?text=shop", [
    { name: "Contoso", projects: [{ id: "shop", name: "Shop", folder: null }], teams: [] }
  ])
  dashboard.answers.set(`${API}/runs/run-142`, { body: { id: run.id, storybook } })
  dashboard.answers.set(`${API}/runs/run-142/record`, {
    body: { run, mine: null, outcome: "review", replacedBy: null, reviewers: [] }
  })

  const open = async (flags: OpenFlags) => {
    clearOutput()
    openBrowser.mockClear()
    await openPage(flags, { keys, openBrowser })

    return readOutput().trim()
  }

  return { open, openBrowser, page: `${dashboard.address}/projects/shop` }
}

it("opens the run of a pull request, or a story in it", async () => {
  const { open, openBrowser, page } = await prepare()

  expect(await open({ run: "142" })).toBe(`Opening ${page}/runs/run-142`)
  expect(openBrowser).toHaveBeenCalledWith(`${page}/runs/run-142`, expect.any(Function))

  await open({ run: "142", story: "button--primary" })
  expect(openBrowser).toHaveBeenCalledWith(`${page}/runs/run-142/button--primary`, expect.any(Function))
})

it("opens the newest run of a project, and the run at an address", async () => {
  const { open, page } = await prepare()

  expect(await open({ project: "shop", browser: false })).toBe(`${page}/runs/run-142`)
  expect(await open({ run: `${page}/runs/run-142`, project: "shop", browser: false })).toBe(`${page}/runs/run-142`)
})

it("only prints the address when nobody wants a browser", async () => {
  const { open, openBrowser, page } = await prepare()

  expect(await open({ run: "142", browser: false })).toBe(`${page}/runs/run-142`)
  expect(await open({ run: "142", browser: false, json: true })).toContain(`"url": "${page}/runs/run-142"`)
  expect(openBrowser).not.toHaveBeenCalled()
})

it("opens the Storybook of a run, also with a story that didn’t change", async () => {
  const { open, page } = await prepare({ state: "ready", url: "/projects/shop/storybooks/run-142" })
  const storybook = { run: "142", storybook: true, browser: false }

  expect(await open(storybook)).toBe(`${page}/storybooks/run-142/`)
  expect(await open({ ...storybook, story: "card--default" })).toBe(
    `${page}/storybooks/run-142/?path=/story/card--default`
  )
})

it("says why a Storybook doesn’t open", async () => {
  const { open, openBrowser } = await prepare()
  await expect(open({ run: "142", storybook: true })).rejects.toThrow("This run has no Storybook that you can open.")

  const waiting = await prepare({ state: "uploading" })
  await expect(waiting.open({ run: "142", storybook: true })).rejects.toMatchObject({ code: "runNotFinished" })
  expect(openBrowser).not.toHaveBeenCalled()
  expect(waiting.openBrowser).not.toHaveBeenCalled()
})

it("refuses what the dashboard has no page for", async () => {
  const { open, openBrowser } = await prepare()

  await expect(open({ run: "142", story: "buton--primary" })).rejects.toThrow("Did you mean button--primary?")
  await expect(open({ run: "142", story: "card--default" })).rejects.toMatchObject({
    code: "invalidOption",
    next: "refracto show card--default --run run-142"
  })
  await expect(open({ run: "2026-03-02T10-00-00-5123-1Z" })).rejects.toMatchObject({ code: "noRun" })
  await expect(open({ run: "142", port: 80 })).rejects.toThrow("--port is only for the review app on this computer")
  expect(openBrowser).not.toHaveBeenCalled()
})
