import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { isSetAside } from "@better-apps/refracto/engine/gate"
import { isChange } from "@better-apps/refracto/review/local/describeChanges"
import { runAddress, storyAddress } from "@better-apps/refracto/reviewAddress"
import { findByName, loadLatestRun } from "./decide.ts"
import { loadProjectConfig } from "./openProject.ts"

/** Whether the review app has a page for the story. It leaves out runs of only a few stories, and stories without a change. */
export function hasStoryPage({ onlyStories, results }: RunRecord, storyId: string): boolean {
  return (
    !onlyStories && results.some((result) => result.storyId === storyId && (isChange(result) || isSetAside(result)))
  )
}

/** Finds the page of a story from the newest run in the review app. Returns its path, such as `/runs/1/button--primary`. */
export async function findStoryPage(name: string): Promise<string> {
  const run = await loadLatestRun(await loadProjectConfig())
  const [story] = findByName(run.results, [name])

  if (run.onlyStories) {
    throw new CommandError("The review app doesn't have the newest run, because that is only about a few stories.", {
      code: "invalidOption",
      next: `refracto show ${name}`
    })
  }

  if (!hasStoryPage(run, story!.storyId)) {
    throw new CommandError("Nothing changed in this story, so the review app doesn't list it in the newest run.", {
      code: "invalidOption",
      next: `refracto show ${name}`
    })
  }

  return storyAddress(runAddress("", run.id), story!.storyId)
}
