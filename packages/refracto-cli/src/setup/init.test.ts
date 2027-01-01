import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import type * as processes from "@better-apps/refracto/project/processes"
import { runCommand, runOrFail } from "@better-apps/refracto/project/processes"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { prepareComputer } from "../fixtures/dashboard.ts"
import { otherTerminals } from "../fixtures/terminals.ts"
import { findProject } from "../project/findProject.ts"
import { login } from "../signIn/login.ts"
import { readSignIn } from "../signIn/savedSignIn.ts"
import { askAddress } from "../terminal/askAddress.ts"
import { openKeyboard } from "../terminal/keyboard.ts"
import { readSize, readTerminal } from "../terminal/readTerminal.ts"
import { init } from "./init.ts"

// Tests have no keyboard, no terminal, and nothing to install from. Git and the files are real.
vi.mock("../project/findProject.ts")

vi.mock("../signIn/login.ts")

vi.mock("../signIn/savedSignIn.ts", { spy: true })

vi.mock("../terminal/askAddress.ts")

vi.mock("../terminal/keyboard.ts", { spy: true })

vi.mock("../terminal/readTerminal.ts", { spy: true })

vi.mock("@better-apps/refracto/project/processes", { spy: true })

const { runCommand: run } = await vi.importActual<typeof processes>("@better-apps/refracto/project/processes")

// Git starts several times in each test, which is slow on a busy computer with Windows.
vi.setConfig({ testTimeout: 20_000 })

const PACKAGES = ["@better-apps/refracto", "@better-apps/refracto-cli", "@better-apps/refracto-container"]
const PLAYWRIGHT = "playwright@~1.62.0"

let installed: { command: string; folder: string }[] = []
let installResult = { code: 0, output: "" }

beforeEach(() => {
  vi.mocked(readSignIn).mockResolvedValue(null)
  vi.mocked(login).mockClear()
  installed = []
  installResult = { code: 0, output: "" }
  vi.mocked(readTerminal).mockResolvedValue({ ...otherTerminals.noColor, isInteractive: false })
  vi.mocked(readSize).mockReturnValue(otherTerminals.noColor)

  vi.mocked(runCommand).mockImplementation(async (command, args, folder) => {
    if (command === "git") {
      return run(command, args, folder)
    }

    installed.push({ command: [command, ...args].join(" "), folder })

    return installResult
  })
})

/** Creates a repository with these files, and starts in one of its folders. */
async function prepare(files: Record<string, string>, folder = "") {
  const computer = await prepareComputer()
  const root = await createTemporaryFolder()

  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true })
    await writeFile(path.join(root, name), content)
  }

  initTestRepository(root)
  const start = process.cwd()
  process.chdir(path.join(root, folder))
  onTestFinished(() => process.chdir(start))

  return { root, ...computer, read: (name: string) => readFile(path.join(root, name), "utf8") }
}

/** Presses these keys in a terminal. */
function press(...keys: string[]) {
  vi.mocked(readTerminal).mockResolvedValue(otherTerminals.noColor)
  const { stdin, stdout } = process
  const before = { stdin: stdin.isTTY, stdout: stdout.isTTY }
  stdin.isTTY = true
  stdout.isTTY = true
  onTestFinished(() => {
    stdin.isTTY = before.stdin
    stdout.isTTY = before.stdout
  })

  vi.mocked(openKeyboard).mockReturnValue({
    read: async () => keys.shift() ?? "escape",
    startOver: () => undefined,
    close: () => undefined
  })
}

const storybook = (folder: string) => ({
  [path.posix.join(folder, "package.json")]: "{}",
  [path.posix.join(folder, ".storybook/main.ts")]: "export default {}"
})

const shop = { ...storybook(""), "package-lock.json": "{}" }
const monorepo = { "package.json": "{}", "pnpm-lock.yaml": "", ...storybook("apps/web"), ...storybook("apps/admin") }

describe("where screenshots run", () => {
  const dashboard = "https://app.refracto.dev/projects/shop"

  it("defaults to Refracto, signs in and connects the selected Storybook", async () => {
    const { read, root, readOutput } = await prepare(monorepo)
    const signIn = { address: "https://app.refracto.dev", token: "private", endsAt: "2099-01-01" }
    vi.mocked(readSignIn).mockResolvedValueOnce(null).mockResolvedValueOnce(signIn)
    vi.mocked(findProject).mockResolvedValueOnce({ name: "Shop", id: "shop", folder: "apps/web", organization: null })
    press("down", "return", "return", "return")

    expect(await init({})).toBe(0)
    expect(readOutput()).toContain("Where should Refracto process screenshots?")
    expect(login).toHaveBeenCalledOnce()
    expect(findProject).toHaveBeenCalledWith(signIn, path.join(root, "apps/web"), expect.any(Number))
    const workflow = await read(WORKFLOW_PATH)
    expect(workflow).toContain("dashboard: " + dashboard)
    expect(workflow).toContain("id-token: write")
    expect(workflow).not.toContain("capture-on")
    expect(workflow).not.toContain(signIn.token)
  })

  it("offers standalone GitHub runners without requiring a dashboard", async () => {
    const { read } = await prepare(shop)
    press("down", "return", "return")
    expect(await init({})).toBe(0)
    const workflow = await read(WORKFLOW_PATH)
    expect(workflow).toContain("capture-on: github")
    expect(workflow).not.toContain("dashboard:")
    expect(workflow).not.toContain("id-token:")
  })

  it("asks separately for the self-hosted farm and dashboard", async () => {
    const { read } = await prepare(shop)
    vi.mocked(askAddress).mockResolvedValueOnce("https://farm.example").mockResolvedValueOnce(dashboard)
    press("end", "return", "return")
    expect(await init({})).toBe(0)
    const workflow = await read(WORKFLOW_PATH)
    expect(workflow).toContain("capture-on: https://farm.example")
    expect(workflow).toContain("dashboard: " + dashboard)
  })

  it.each([undefined, "refracto", "github", "https://farm.example"])(
    "sets up %s without a terminal or browser",
    async (captureOn) => {
      const { read, readOutput } = await prepare(shop)
      expect(await init({ yes: true, json: true, dashboard, captureOn })).toBe(0)
      expect(JSON.parse(readOutput())).toMatchObject({ captureOn: captureOn ?? "refracto", dashboard })
      const workflow = await read(WORKFLOW_PATH)
      expect(workflow).toContain("dashboard: " + dashboard)

      const override = workflow.match(/capture-on: (.+)/)?.[1]
      expect(override).toBe(captureOn === "refracto" ? undefined : captureOn)
      expect(login).not.toHaveBeenCalled()
    }
  )

  it("skips just the destination question when given a flag", async () => {
    const { readOutput } = await prepare(shop)
    press("escape")
    expect(await init({ captureOn: "github" })).toBe(130)
    expect(readOutput()).not.toContain("Where should Refracto process screenshots?")
    expect(readOutput()).toContain("GitHub Actions will take and compare screenshots")
    expect(installed).toEqual([])
  })

  it("requires a dashboard for unattended farm setup before installing anything", async () => {
    await prepare(shop)
    await expect(init({ yes: true })).rejects.toMatchObject({ code: "projectNeeded" })
    expect(installed).toEqual([])
  })

  it.each([
    { captureOn: "local" },
    { captureOn: "http://farm.example" },
    { captureOn: "https://farm.example/path" },
    { dashboard: "https://name:secret@dashboard.example" },
    { dashboard: dashboard + "?token=secret" }
  ])("rejects invalid workflow settings %o", async (flags) => {
    await prepare(shop)
    await expect(init({ yes: true, ...flags })).rejects.toMatchObject({ code: "invalidOption" })
    expect(installed).toEqual([])
  })
})

describe("what it adds", () => {
  it("adds the packages, the settings, and the workflow", async () => {
    const { root, read, readOutput } = await prepare(shop)

    expect(await init({ yes: true, captureOn: "github" })).toBe(0)
    expect(installed).toEqual([
      { command: `npm install --save-dev ${[...PACKAGES, PLAYWRIGHT].join(" ")}`, folder: root }
    ])
    expect(await read("refracto.config.ts")).toContain("runner: containerRunner()")
    expect(await read(WORKFLOW_PATH)).toBe(`name: Refracto

on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  refracto:
    permissions:
      contents: read
      actions: read
    uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
    with:
      capture-on: github
`)
    expect(readOutput()).toContain("npx refracto run")
  })

  it("adds nothing a second time, and changes nothing that is there", async () => {
    const files = {
      ...shop,
      "package.json": JSON.stringify({
        devDependencies: Object.fromEntries([...PACKAGES, "playwright"].map((name) => [name, "catalog:"]))
      }),
      "refracto.config.mjs": "export default {}"
    }

    const { read } = await prepare(files)
    await init({ yes: true, captureOn: "github" })
    const workflow = await read(WORKFLOW_PATH)
    const { readOutput } = await prepareComputer()

    expect(await init({})).toBe(0)
    expect(readOutput()).toContain("already")
    expect(await read(WORKFLOW_PATH)).toBe(workflow)
    expect(await read("refracto.config.mjs")).toBe("export default {}")
    expect(installed).toEqual([])
  })

  it("adds a job for a second Storybook to the workflow of the first", async () => {
    const { read, root } = await prepare(monorepo)

    process.chdir("apps/web")
    await init({ yes: true, captureOn: "github" })
    process.chdir("../admin")
    await init({ yes: true, captureOn: "github" })
    const workflow = await read(WORKFLOW_PATH)

    expect(workflow).toContain("  web:\n")
    expect(workflow).toContain("  admin:\n")
    expect(workflow).toContain("folder: apps/admin")
    expect(workflow.match(/capture-on: github/g)).toHaveLength(2)
    expect(installed.map(({ folder }) => path.relative(root, folder))).toEqual([
      path.join("apps", "web"),
      path.join("apps", "admin")
    ])
  })

  it.each([
    [
      "the top of a pnpm workspace",
      { "pnpm-lock.yaml": "", "pnpm-workspace.yaml": "" },
      "pnpm add --save-dev --workspace-root @",
      null
    ],
    ["Yarn 1", { "yarn.lock": "" }, "yarn add --dev @", "install: yarn install --frozen-lockfile"],
    [
      "a later Yarn",
      { "yarn.lock": "", ".yarnrc.yml": "nodeLinker: node-modules" },
      "yarn add --dev @",
      "before-build: corepack enable"
    ],
    ["Bun", { "bun.lock": "" }, "bun add --dev @", "install: bun install --frozen-lockfile"]
  ])("uses the package manager of the project: %s", async (_name, files, command, line) => {
    const { read } = await prepare({ ...storybook(""), ...files })
    await init({ yes: true, captureOn: "github" })

    expect(installed[0]?.command).toContain(command)
    // YAML has quotes around a value with spaces.
    expect((await read(WORKFLOW_PATH)).replaceAll('"', "")).toContain(line ?? "review.yml@v0")
  })

  it("says when the Playwright of the project doesn't fit", async () => {
    const { readOutput } = await prepare({
      ...shop,
      "package.json": `{ "devDependencies": { "playwright": "^1.50.0" } }`
    })

    await init({ yes: true, captureOn: "github" })

    expect(installed[0]?.command).not.toContain("playwright")
    expect(readOutput()).toContain("this project has ^1.50.0")
  })

  it("asks for the Playwright that the container needs", async () => {
    const container = new URL("../../../refracto-container/package.json", import.meta.url)
    const { peerDependencies } = JSON.parse(await readFile(container, "utf8"))

    expect(PLAYWRIGHT).toBe(`playwright@${peerDependencies.playwright}`)
  })

  it("adds no files when the packages can't be added", async () => {
    const { root } = await prepare(shop)
    installResult = { code: 1, output: "Fetching\nThe registry isn't answering" }

    await expect(init({ yes: true, captureOn: "github" })).rejects.toMatchObject({
      code: "installFailed",
      message: expect.stringContaining("The registry isn't answering")
    })
    await expect(access(path.join(root, "refracto.config.ts"))).rejects.toThrow("ENOENT")
    await expect(access(path.join(root, WORKFLOW_PATH))).rejects.toThrow("ENOENT")
  })
})

describe("a project that installs its own packages", () => {
  const own = { ...storybook("docs"), "package-lock.json": "{}" }

  it("adds the packages that only the folder above has", async () => {
    const { root } = await prepare({
      ...own,
      "package.json": JSON.stringify({ devDependencies: { "@better-apps/refracto": "1.0.0" } }),
      "docs/package-lock.json": "{}"
    })

    await init({ yes: true, captureOn: "github" })

    expect(installed).toEqual([
      { command: `npm install --save-dev ${[...PACKAGES, PLAYWRIGHT].join(" ")}`, folder: path.join(root, "docs") }
    ])
  })

  it("uses the version of Yarn that it has", async () => {
    const { read } = await prepare({
      ...own,
      "docs/package.json": `{ "packageManager": "yarn@4.9.0" }`,
      "docs/yarn.lock": "",
      "docs/.yarnrc.yml": "nodeLinker: node-modules"
    })

    await init({ yes: true, captureOn: "github" })

    expect(await read(WORKFLOW_PATH)).toContain("corepack enable && yarn install --immutable")
  })
})

describe("which Storybook", () => {
  it("leaves out one that was just deleted", async () => {
    const { root, read } = await prepare({ "package.json": "{}", ...storybook("old"), ...storybook("apps/web") })
    await runOrFail("git", ["add", "."], root)
    await rm(path.join(root, "old"), { recursive: true })

    await init({ yes: true, captureOn: "github" })

    expect(await read("apps/web/refracto.config.ts")).toContain("containerRunner()")
  })

  it("takes the one that the folder belongs to", async () => {
    const { read, clearOutput } = await prepare({ ...monorepo, "apps/web/src/index.ts": "" }, "apps/web/src")
    clearOutput()
    await init({ yes: true, captureOn: "github" })

    expect(await read("apps/web/refracto.config.ts")).toContain("containerRunner")
  })

  it("asks when there are several, and then says how to get there", async () => {
    const { read, readOutput } = await prepare(monorepo)
    press("down", "return", "down", "return", "return")

    expect(await init({})).toBe(0)
    expect(await read("apps/web/refracto.config.ts")).toContain("containerRunner")
    expect(readOutput()).toContain("cd apps/web")
  })

  it("names them for a script, which can't choose", async () => {
    await prepare(monorepo)

    await expect(init({ yes: true, json: true })).rejects.toMatchObject({
      code: "folderNeeded",
      message: expect.stringContaining("apps/admin, apps/web"),
      next: "refracto init --yes --cwd apps/admin"
    })
  })

  it("leaves out templates, and what Git ignores", async () => {
    const { read } = await prepare({
      "package.json": "{}",
      ".gitignore": "vendor",
      ...storybook("apps/web"),
      ...storybook("vendor/library"),
      ...storybook("templates/app"),
      "templates/app/package.json": `{ "name": "__PACKAGE_NAME__" }`,
      ...storybook("templates/library"),
      "templates/library/package.json": `{ "name": "{{name}}", {{dependencies}} }`
    })

    await init({ yes: true, captureOn: "github" })

    expect(await read("apps/web/refracto.config.ts")).toContain("containerRunner")
  })
})

describe("when it can't go on", () => {
  it("needs the folder with the packages, which a later Yarn leaves out", async () => {
    await prepare({ ...storybook(""), "yarn.lock": "", ".yarnrc.yml": "nodeLinker: pnp" })

    await expect(init({ yes: true })).rejects.toMatchObject({ code: "nodeModulesNeeded" })
    expect(installed).toEqual([])
  })

  it("changes nothing when someone cancels", async () => {
    const { root } = await prepare(shop)
    press("x", "escape")

    expect(await init({})).toBe(130)
    expect(installed).toEqual([])
    await expect(access(path.join(root, "refracto.config.ts"))).rejects.toThrow("ENOENT")
  })

  it("adds nothing without a yes", async () => {
    await prepare(shop)

    await expect(init({ json: true })).rejects.toMatchObject({ code: "terminalNeeded", next: "refracto init --yes" })
    expect(installed).toEqual([])
  })

  it("needs a Storybook, and a repository", async () => {
    await prepare({ "package.json": "{}" })
    await expect(init({ yes: true })).rejects.toMatchObject({ code: "storybookNeeded" })

    process.chdir(await createTemporaryFolder())
    await expect(init({ yes: true })).rejects.toMatchObject({ code: "repositoryNeeded" })
    process.chdir(path.dirname(process.cwd()))
  })
})
