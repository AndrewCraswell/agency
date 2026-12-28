import { mkdir } from "node:fs/promises"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { runOrFail } from "@better-apps/refracto/project/processes"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { createKeyStore, openDashboard, prepareComputer } from "./fixtures/dashboard.ts"
import { openHome } from "./home.ts"
import { saveSignIn } from "./signIn/savedSignIn.ts"

const PROJECTS = "/api/projects?repository=contoso%2Fshop&host=github.com"
const RUNS = "/projects/shop/api/runs"
const now = () => new Date("2026-03-02T12:00:00Z")
const output = { isTTY: true, columns: 100, rows: 40, getColorDepth: () => 4, write: () => true }

const shop = { id: "shop", name: "Shop", repository: "Contoso/shop", folder: "packages/web" }
const blog = { id: "blog", name: "Blog", repository: "contoso/blog", folder: "packages/web" }

const run = (outcome: string, title: string, number: number | null) => ({
  title,
  outcome,
  branch: "user/lydia/buttons",
  pullRequest: number === null ? null : { number },
  author: { name: "Lydia Bauer" },
  startedAt: "2026-03-02T10:00:00Z"
})

/** Someone who is signed in, in a folder of a repository that has a project. */
async function prepare() {
  await prepareComputer()
  const dashboard = await openDashboard()
  const { keys } = createKeyStore()
  const signIn = { address: dashboard.address, token: "refracto_alex", endsAt: "2027-03-28T10:00:00.000Z" }
  dashboard.tokens.add(signIn.token)
  await saveSignIn(signIn, keys)

  dashboard.lists.set(PROJECTS, [
    { name: "Contoso", projects: [blog], teams: [{ projects: [shop] }, { projects: [shop] }] }
  ])
  dashboard.lists.set(RUNS, [
    run("capturing", "Taller header", null),
    run("review", "New buttons", 142),
    run("approved", "Old news", 7)
  ])

  const root = await createTemporaryFolder()
  initTestRepository(root)
  await runOrFail("git", ["remote", "add", "origin", "git@github.com:contoso/shop.git"], root)
  const folder = path.join(root, "packages", "web", "src")
  await mkdir(folder, { recursive: true })
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(folder)
  onTestFinished(() => cwd.mockRestore())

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
