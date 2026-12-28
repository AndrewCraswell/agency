import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { describeEnvironmentChange } from "@better-apps/refracto/engine/environmentChange"
import { listNewViolations, needsReview } from "@better-apps/refracto/engine/gate"
import { findComparison } from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { exportPicture, pictureFolder } from "./exportPicture.ts"
import { measureDifference } from "./measureDifference.ts"
import { readPictures } from "./readPictures.ts"
import type { ReviewStep } from "./review.ts"
import type { IssuesStep, MatchingStep, PictureStep } from "./screens/drawReview.ts"
import { viewIssues } from "./viewIssues.ts"
import { firstLine, readPicture } from "./viewRun.ts"

/** Reads everything that people have to see for a decision. */
export async function viewStep(
  run: RunRecord,
  step: ReviewStep,
  blobs: BlobStore
): Promise<IssuesStep | MatchingStep | PictureStep> {
  switch (step.part) {
    case "image":
      return viewPicture(run, step.result, blobs)
    case "violations":
      return viewNewIssues(run, step.results, blobs)
    case "matching":
      return { kind: "matching", stories: step.results.length, note: describeEnvironmentChange(run) }
  }
}

async function viewPicture(run: RunRecord, result: StoryResult, blobs: BlobStore): Promise<PictureStep> {
  const { areas, share, sizeChanged } = measureDifference(findComparison(result))
  const { isBeforeMissing, ...pictures } = await readPictures(result, { blobs, folder: pictureFolder(run.id) })

  return {
    ...pictures,
    kind: "picture",
    id: firstLine(result.storyId),
    state: findState(result),
    mode: firstLine(result.mode),
    modes: run.results
      .filter((other) => other.storyId === result.storyId && needsReview(other, "image"))
      .map(({ mode }) => firstLine(mode)),
    areas: areas ?? [],
    share,
    sizeChanged: sizeChanged ?? false,
    note: isBeforeMissing ? "The approved picture isn't on this computer." : describePicture(result)
  }
}

function findState({ outcome }: StoryResult): PictureStep["state"] {
  if (outcome.status === "removed") {
    return "removed"
  }

  return outcome.status === "captured" && outcome.visual.status === "changed" ? "changed" : "new"
}

/** Says what people should know about a picture before they decide. */
export function describePicture({ outcome }: StoryResult): string | null {
  if (outcome.status === "removed") {
    return "This story is no longer in the Storybook. Approve to delete its picture."
  }

  if (outcome.status !== "captured") {
    return null
  }

  const { visual } = outcome

  if (visual.unstable) {
    return visual.status === "new"
      ? "Two captures of this story disagreed, so this picture may be the wrong one."
      : "Two captures of this story disagreed, so the difference may not be yours."
  }

  return visual.status === "new" && visual.previous
    ? "Compared with the picture from before the browser upgrade."
    : null
}

/** The picture is of the first mode. */
async function viewNewIssues(run: RunRecord, results: readonly StoryResult[], blobs: BlobStore): Promise<IssuesStep> {
  const first = results[0]!
  const places = { blobs, folder: pictureFolder(run.id) }
  const issues = viewIssues(first, results, listNewViolations)

  // Each issue is in at least one of these.
  const pictured = new Set([
    first,
    ...issues.flatMap(({ having, isInPicture }) => (isInPicture ? [] : having.slice(0, 1)))
  ])

  const files = await Promise.all(
    Array.from(pictured, async (result) => {
      const { after } = findLooks(result)

      return after && exportPicture(places, result, "after", after.image)
    })
  )

  return {
    kind: "issues",
    id: firstLine(first.storyId),
    modes: results.map(({ mode }) => firstLine(mode)),
    picture: await readPicture(first, blobs),
    files: files.filter((file) => file !== null),
    issues: issues.map(({ issue }) => issue)
  }
}
