import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { saveFlakyMark } from "@better-apps/refracto/engine/decisions"
import { plural } from "@better-apps/refracto/plural"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { checkNames, findStories, loadLatestRun } from "./decide.ts"
import { loadProjectConfig } from "./openProject.ts"
import { print, printJson } from "./output.ts"

export interface FlakyFlags {
  /** Takes the mark away. */
  off?: boolean
  json?: boolean
}

/** Sets stories of the newest run aside that change on their own, or takes them back. */
export async function markFlaky(names: readonly string[], { off = false, json = false }: FlakyFlags): Promise<void> {
  checkNames(names, {})
  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)
  const storyIds = findStories(run.results, names)

  if (findUnmarked(run, storyIds, !off).length > 0) {
    await saveFlakyMark(config.records, run, { storyIds, isFlaky: !off }, await readGitDetails(process.cwd()))
  }

  print(`${describeMark(storyIds.length, !off)}.`)

  if (json) {
    printJson({ stories: storyIds, flaky: !off })
  }
}

/** Finds the stories that don't have the mark yet, or still have it. */
export function findUnmarked({ results }: RunRecord, storyIds: readonly string[], isFlaky: boolean): string[] {
  return storyIds.filter((id) =>
    results.some((result) => result.storyId === id && (result.isFlaky ?? false) !== isFlaky)
  )
}

export function describeMark(count: number, isFlaky: boolean): string {
  const stories = plural(count, "story", "stories")

  return isFlaky ? `Marked ${stories} as flaky` : `Took the flaky mark off ${stories}`
}
