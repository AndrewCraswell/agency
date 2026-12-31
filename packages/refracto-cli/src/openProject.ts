import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { CommandError } from "@better-apps/refracto/commandError"
import type * as projectModule from "@better-apps/refracto/project"

export type Project = typeof projectModule

export type { Progress, ResolvedConfig } from "@better-apps/refracto/project"

const ENTRY = "@better-apps/refracto/project"

/** The version of `ENTRY` that this command line works with. Refracto says there when it has to change. */
const PROJECT_API = 3

/**
 * Loads the Refracto that the project has installed. It captures and compares, so everyone who works on the project gets the
 * same pictures, whatever version of the command line they have.
 */
export async function openProject(): Promise<Project> {
  // The second place is for projects that share one Refracto, such as the packages of a monorepo.
  const file = findEntry(path.join(process.cwd(), "package.json")) ?? findEntry(import.meta.url)

  if (!file) {
    throw new CommandError(
      "This command needs a project with Refracto. Add `@better-apps/refracto` and `playwright` to its `devDependencies`, or run it in another folder.",
      { code: "projectNeeded" }
    )
  }

  const project: Project = await import(pathToFileURL(file).href)
  checkVersion(project.PROJECT_API)

  return project
}

/** Reads the settings of the project in this folder. */
export async function loadProjectConfig(): Promise<projectModule.ResolvedConfig> {
  const project = await openProject()

  return project.loadConfig(process.cwd())
}

/** Finds the file the way Node does from another file. Returns null when Refracto isn't installed there. */
function findEntry(from: string): string | null {
  try {
    return createRequire(from).resolve(ENTRY)
  } catch (error) {
    // This one is installed, but it's from before the command line had its own package.
    if (error instanceof Error && "code" in error && error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED") {
      checkVersion(0)
    }

    return null
  }
}

/** Stops before a command does half of its work with a Refracto that it doesn't fit. */
function checkVersion(version: number): void {
  if (version !== PROJECT_API) {
    throw new CommandError(
      version < PROJECT_API
        ? "This project's Refracto is too old for this command line. Update `@better-apps/refracto` in the project."
        : "This project's Refracto is too new for this command line. Update `@better-apps/refracto-cli`.",
      { code: "versionMismatch" }
    )
  }
}

export async function openLatestRun(config: projectModule.ResolvedConfig) {
  const run = await config.records.openRun()

  if (!run) {
    throw new CommandError("There is no run on this computer yet.", { code: "noRun", next: "refracto run" })
  }

  return run
}
