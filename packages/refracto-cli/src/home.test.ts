import { stripVTControlCharacters } from "node:util"
import { runOrFail } from "@better-apps/refracto/project/processes"
import { expect, it } from "vite-plus/test"
import { createKeyStore, prepareProject } from "./fixtures/dashboard.ts"
import { openHome } from "./home.ts"

const PROJECTS = "/api/projects?repository=contoso%2Fshop&host=github.com"
const RUNS = "/projects/shop/api/runs"
const now = () => new Date("2026-03-02T12:00:00Z")
const output = { isTTY: true, columns: 100, rows: 40, getColorDepth: () => 4, write: () => true }

const run = (outcome: string, title: string, number: number | null) => ({
  id: "run-1",
  title,
  outcome,
  branch: "user/lydia/buttons",
  pullRequest: number === null ? null : { number, url: null },
  commit: { id: "9b1f0c4" },
  counts: { changed: 1, approved: 0, rejected: 0, open: 1 },
  author: { name: "Lydia Bauer" },
  startedAt: "2026-03-02T10:00:00Z"
})

/** Someone who is signed in, in a folder of a repository that has a project. */
async function prepare() {
  const { dashboard, keys } = await prepareProject()

  dashboard.lists.set(RUNS, [
    run("capturing", "Taller header", null),
    run("review", "New buttons", 142),
    run("approved", "Old news", 7)
  ])

  const read = async (changes: Partial<typeof output> = {}) => {
    const text = await openHome({ ...output, ...changes }, { keys, now })

    return text === null ? null : stripVTControlCharacters(text).replaceAll(/ {2,}/g, " | ")
  }

  return { dashboard, read }
}

it("shows the runs that need someone, in the project of this folder", async () => {
  const { dashboard, read } = await prepare()
  const text = await read()

  expect(text).toContain("Alex Kim, Contoso")
  expect(text).toContain("Needs your review\n\n | #142 | New buttons | Lydia Bauer | 2 hours ago")
  expect(text).toContain("Taking pictures\n\n | user/lydia/buttons | Taller header | Lydia Bauer | 2 hours ago")
  expect(text).toContain(`All runs: ${dashboard.address}/projects/shop/runs`)
  expect(text).not.toContain("Old news")
})

it("leaves everyone else with the list of commands", async () => {
  const { dashboard, read } = await prepare()
  expect(await read({ isTTY: false })).toBeNull()
  expect(dashboard.requests).toEqual([])

  dashboard.lists.set(PROJECTS, [{ name: "Contoso", projects: [], teams: [] }])
  expect(await read()).toBeNull()

  dashboard.isDown = true
  expect(await read()).toBeNull()

  dashboard.isDown = false
  dashboard.tokens.clear()
  expect(await read()).toBeNull()

  // Another store has no key for this sign-in.
  expect(await openHome(output, { keys: createKeyStore().keys, now })).toBeNull()
})

it("asks for the original repository when nobody has a project for the fork", async () => {
  const { dashboard, read } = await prepare()
  await runOrFail("git", ["remote", "rename", "origin", "upstream"], process.cwd())
  await runOrFail("git", ["remote", "add", "origin", "https://github.com/alex/shop"], process.cwd())
  dashboard.lists.set("/api/projects?repository=alex%2Fshop&host=github.com", [])

  expect(await read()).toContain("#142 | New buttons")
})
