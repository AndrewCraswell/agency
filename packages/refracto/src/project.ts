import type * as configFile from "./project/config.ts"
import type * as countPartsFile from "./project/countParts.ts"
import type * as fetchRunFile from "./project/fetchRun.ts"
import type * as followFile from "./project/follow.ts"
import type * as mergeFile from "./project/merge.ts"
import type * as openAppFile from "./project/openApp.ts"
import type * as runFile from "./project/run.ts"

export type { ResolvedConfig } from "./project/config.ts"

export type { Progress, ReportProgress } from "./project/progress.ts"

/**
 * This file is what the command line asks of a project's own Refracto. It loads it from the project, so both can have
 * different versions. After a change that an older command line can't work with, give this the next number.
 */
export const PROJECT_API = 3

// Each function loads its code when someone calls it. Loading everything takes about a second longer, for every command.

export const loadConfig: typeof configFile.loadConfig = async (...args) => {
  const file = await import("./project/config.ts")

  return file.loadConfig(...args)
}

export const run: typeof runFile.run = async (...args) => {
  const file = await import("./project/run.ts")

  return file.run(...args)
}

export const build: typeof runFile.build = async (...args) => {
  const file = await import("./project/run.ts")

  return file.build(...args)
}

export const countParts: typeof countPartsFile.countParts = async (...args) => {
  const file = await import("./project/countParts.ts")

  return file.countParts(...args)
}

export const merge: typeof mergeFile.merge = async (...args) => {
  const file = await import("./project/merge.ts")

  return file.merge(...args)
}

export const follow: typeof followFile.follow = async (...args) => {
  const file = await import("./project/follow.ts")

  return file.follow(...args)
}

export const fetchRun: typeof fetchRunFile.fetchRun = async (...args) => {
  const file = await import("./project/fetchRun.ts")

  return file.fetchRun(...args)
}

export const openApp: typeof openAppFile.openApp = async (...args) => {
  const file = await import("./project/openApp.ts")

  return file.openApp(...args)
}
