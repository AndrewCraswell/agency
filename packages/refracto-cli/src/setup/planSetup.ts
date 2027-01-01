import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { fileExists } from "@better-apps/refracto/adapters/files"
import { CommandError } from "@better-apps/refracto/commandError"
import { findLockfile, findPackageManager, type PackageManager } from "@better-apps/refracto/project/packageManager"
import { runCommand } from "@better-apps/refracto/project/processes"
import { hasJobFor } from "@better-apps/refracto/review/findJob"
import { isTemplate } from "@better-apps/refracto/review/isTemplate"
import { readPackageName } from "@better-apps/refracto/review/readPackageName"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { joinLines, writeWorkflow } from "@better-apps/refracto/review/writeWorkflow"
import { z } from "zod"

/** It talks to the browser in the image, so it has to be this version. */
const PLAYWRIGHT_VERSION = "~1.62.0"

/** What each package is added as. */
const PACKAGES = new Map([
  ["@better-apps/refracto", "@better-apps/refracto"],
  ["@better-apps/refracto-cli", "@better-apps/refracto-cli"],
  ["@better-apps/refracto-container", "@better-apps/refracto-container"],
  ["playwright", `playwright@${PLAYWRIGHT_VERSION}`]
])

const CONFIG_FILES = ["refracto.config.ts", "refracto.config.mts", "refracto.config.js", "refracto.config.mjs"]

const CONFIG = `import { defineConfig } from "@better-apps/refracto"
import { containerRunner } from "@better-apps/refracto-container"

export default defineConfig({
  runner: containerRunner()
})
`

const packageSchema = z.object({
  packageManager: z.string().optional(),
  workspaces: z.unknown().optional(),
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({})
})

type PackageFile = z.output<typeof packageSchema>

/** A file to write. `path` starts at the top of the repository, and always has forward slashes. */
export interface SetupFile {
  path: string
  /** Null when the repository has what it needs. */
  content: string | null
}

export interface CaptureSettings {
  captureOn: string
  dashboardUrl: string | null
}

export interface SetupPlan {
  /** The top of the repository. */
  root: string
  /** The project's folder in it. Empty when it is the whole repository. */
  folder: string
  manager: PackageManager
  /** Which packages are missing. */
  packages: readonly string[]
  isWorkspaceRoot: boolean
  config: SetupFile
  workflow: { path: string; write: ((capture: CaptureSettings) => string) | null }
  /** The version of Playwright that the project has, when it doesn't fit. */
  wrongPlaywright: string | null
}

/** Finds the top of the repository that a folder is in. */
export async function findRepository(folder: string): Promise<string> {
  const root = await readGit(folder, "rev-parse", "--show-toplevel")

  if (root === null) {
    throw new CommandError(
      "This folder isn't in a Git repository. Refracto keeps the approved pictures with your code.",
      {
        code: "repositoryNeeded",
        next: "git init",
        nextReason: "Start a repository here"
      }
    )
  }

  return path.resolve(root)
}

/** Lists the folders that have a Storybook, except for templates and what Git ignores. */
export async function findStorybooks(root: string): Promise<string[]> {
  const files = await readGit(
    root,
    "-c",
    "core.quotePath=false",
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ":(glob)**/.storybook/main.*"
  )

  const paths = (files ?? "").split("\n").filter(Boolean)

  // Git still lists a file that someone deleted, until they stage that.
  const exist = await Promise.all(paths.map((file) => fileExists(path.join(root, file))))
  const settings = paths.filter((_, index) => exist[index])
  const folders = [...new Set(settings.map((file) => file.replace(/\/?\.storybook\/main\.[^/]+$/, "")))].toSorted()

  const templates = await Promise.all(
    folders.map(async (folder) => {
      const [packageJson, fileNames] = await Promise.all([
        readText(path.join(root, folder, "package.json")),
        readdir(path.join(root, folder))
      ])

      return isTemplate(readPackageName(packageJson), fileNames)
    })
  )

  return folders.filter((_folder, index) => !templates[index])
}

/**
 * Picks the Storybooks that someone in this folder can mean. That is the one it belongs to, or else those below it, or else
 * all of them.
 */
export function chooseNear(storybooks: readonly string[], folder: string): readonly string[] {
  const own = storybooks
    .filter((storybook) => isInside(folder, storybook))
    .toSorted((first, second) => second.length - first.length)

  if (own[0] !== undefined) {
    return [own[0]]
  }

  const below = storybooks.filter((storybook) => isInside(storybook, folder))

  return below.length > 0 ? below : storybooks
}

const isInside = (folder: string, parent: string) =>
  parent === "" || folder === parent || folder.startsWith(`${parent}/`)

/** Finds out what a project has already, and what it needs. Changes nothing. */
export async function planSetup(root: string, folder: string): Promise<SetupPlan> {
  const project = path.join(root, folder)

  const installFolder = await findInstallFolder(root, project)

  const [own, top, manager, mainBranch, existing, configs] = await Promise.all([
    readPackage(project),
    readPackage(installFolder),
    findPackageManager(project),
    findMainBranch(root),
    readText(path.join(root, WORKFLOW_PATH)),
    Promise.all(CONFIG_FILES.map(async (name) => ((await fileExists(path.join(project, name))) ? name : null)))
  ])

  if (!own) {
    throw new CommandError(`There is no package.json next to the Storybook in ${folder || "this repository"}.`, {
      code: "projectNeeded"
    })
  }

  const installed = { ...top?.dependencies, ...top?.devDependencies, ...own.dependencies, ...own.devDependencies }
  const config = configs.find((name) => name !== null)
  const hasModernYarn = manager.name === "yarn" && (await isModernYarn(installFolder, top))
  const playwright = installed["playwright"]

  if (hasModernYarn && !(await hasNodeModules(installFolder))) {
    throw new CommandError(
      "This project uses Yarn without a node_modules folder, and Refracto needs one. Add `nodeLinker: node-modules` to .yarnrc.yml, and run `yarn install`.",
      { code: "nodeModulesNeeded" }
    )
  }

  return {
    root,
    folder,
    manager,
    packages: [...PACKAGES].flatMap(([name, wanted]) => (name in installed ? [] : [wanted])),
    isWorkspaceRoot: project === installFolder && !hasModernYarn && (await isWorkspace(project, own)),
    config: {
      path: path.posix.join(folder, config ?? CONFIG_FILES[0]!),
      content: config === undefined ? CONFIG : null
    },
    workflow: {
      path: WORKFLOW_PATH,
      write:
        existing !== null && hasJobFor(existing, folder)
          ? null
          : (capture) =>
              joinLines(
                writeWorkflow({
                  folder,
                  mainBranch,
                  dashboardUrl: capture.dashboardUrl,
                  captureOn: capture.captureOn === "refracto" ? null : capture.captureOn,
                  existing,
                  ...describeInstall(manager, hasModernYarn)
                })
              )
    },
    wrongPlaywright: playwright !== undefined && !fitsPlaywright(playwright) ? playwright : null
  }
}

/** The workflow installs by itself with pnpm and npm. */
function describeInstall({ name }: PackageManager, hasModernYarn: boolean) {
  if (name === "bun") {
    return { install: "bun install --frozen-lockfile" }
  }

  if (name !== "yarn") {
    return {}
  }

  return hasModernYarn
    ? { install: "corepack enable && yarn install --immutable", beforeBuild: "corepack enable" }
    : { install: "yarn install --frozen-lockfile" }
}

/**
 * Returns the folder where the packages of a project are installed. The packages of a folder above that aren't there, so the
 * project can't count on them.
 */
async function findInstallFolder(root: string, project: string): Promise<string> {
  const lockfile = await findLockfile(project)

  if (lockfile && !path.relative(root, lockfile.folder).startsWith("..")) {
    return lockfile.folder
  }

  return (await readPackage(root))?.workspaces === undefined ? project : root
}

/** From version 2 on, Yarn has other options. */
async function isModernYarn(folder: string, top: PackageFile | null): Promise<boolean> {
  const [, version] = /^yarn@(\d+)/.exec(top?.packageManager ?? "") ?? []

  return version === undefined ? fileExists(path.join(folder, ".yarnrc.yml")) : Number(version) > 1
}

/** From version 2 on, Yarn only makes that folder for those who ask. */
async function hasNodeModules(folder: string): Promise<boolean> {
  const settings = await readText(path.join(folder, ".yarnrc.yml"))

  return /^nodeLinker:\s*["']?(?:node-modules|pnpm)\b/m.test(settings ?? "")
}

async function isWorkspace(folder: string, own: PackageFile): Promise<boolean> {
  return own.workspaces !== undefined || (await fileExists(path.join(folder, "pnpm-workspace.yaml")))
}

/** A version that comes from somewhere else, such as `catalog:`, can't be checked here. */
function fitsPlaywright(version: string): boolean {
  const [, major, minor] = /^[~^]?(\d+)\.(\d+)/.exec(version) ?? []

  return major === undefined || PLAYWRIGHT_VERSION.startsWith(`~${major}.${minor}.`)
}

/** The branch that pull requests go into. */
async function findMainBranch(root: string): Promise<string> {
  const remote = await readGit(root, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")

  if (remote) {
    return remote.replace(/^origin\//, "")
  }

  const branches = (await readGit(root, "show-ref", "--heads"))?.split("\n") ?? []
  const usual = ["main", "master"].find((name) => branches.some((line) => line.endsWith(` refs/heads/${name}`)))

  return usual ?? ((await readGit(root, "branch", "--show-current")) || "main")
}

async function readPackage(folder: string): Promise<PackageFile | null> {
  const content = await readText(path.join(folder, "package.json"))

  return content === null ? null : packageSchema.parse(JSON.parse(content))
}

const readText = (file: string) => readFile(file, "utf8").catch(() => null)

async function readGit(folder: string, ...args: string[]): Promise<string | null> {
  const { code, output } = await runCommand("git", args, folder)

  return code === 0 ? output.trim() : null
}
