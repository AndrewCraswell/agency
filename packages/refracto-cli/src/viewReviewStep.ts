import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { readBlob } from "@better-apps/refracto/engine/blobs"
import { describeEnvironmentChange } from "@better-apps/refracto/engine/environmentChange"
import { listNewViolations, needsReview } from "@better-apps/refracto/engine/gate"
import { readPng } from "@better-apps/refracto/engine/pngFiles"
import { findComparison } from "@better-apps/refracto/review/local/describeChanges"
import { readStandard } from "@better-apps/refracto/review/local/describeIssues"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { exportPicture, pictureFolder } from "./exportPicture.ts"
import { listNewIssues } from "./issues.ts"
import { measureDifference } from "./measureDifference.ts"
import type { ReviewStep } from "./review.ts"
import type { IssuesStep, MatchingStep, PictureStep } from "./screens/drawReview.ts"
import type { Pixels } from "./terminal/scalePicture.ts"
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
      return viewIssues(run, step.results, blobs)
    case "matching":
      return { kind: "matching", stories: step.results.length, note: describeEnvironmentChange(run) }
  }
}

async function viewPicture(run: RunRecord, result: StoryResult, blobs: BlobStore): Promise<PictureStep> {
  const looks = findLooks(result)
  const comparison = findComparison(result)
  const { areas, share, sizeChanged } = measureDifference(comparison)
  const places = { blobs, folder: pictureFolder(run.id) }

  const read = async (name: "after" | "before" | "difference", image: string | null | undefined) => {
    const [file, pixels] = image
      ? await Promise.all([exportPicture(places, result, name, image), readPixels(blobs, image)])
      : [null, null]

    return { file, pixels }
  }

  const [before, after, difference] = await Promise.all([
    read("before", looks.before?.image),
    read("after", looks.after?.image),
    read("difference", comparison?.status === "different" ? comparison.diffImage : null)
  ])

  const isMissing = Boolean(looks.before && !before.pixels)

  return {
    kind: "picture",
    id: firstLine(result.storyId),
    state: findState(result),
    mode: firstLine(result.mode),
    modes: run.results
      .filter((other) => other.storyId === result.storyId && needsReview(other, "image"))
      .map(({ mode }) => firstLine(mode)),
    before: before.pixels,
    after: after.pixels,
    difference: difference.pixels,
    areas: areas ?? [],
    share,
    sizeChanged: sizeChanged ?? false,
    files: [before, after, difference].flatMap(({ file }) => file ?? []),
    note: isMissing ? "The approved picture isn't on this computer." : describePicture(result)
  }
}

async function readPixels(blobs: BlobStore, hash: string): Promise<Pixels | null> {
  const bytes = await readBlob(blobs, hash)

  return bytes && readPng(bytes)
}

function findState({ outcome }: StoryResult): PictureStep["state"] {
  if (outcome.status === "removed") {
    return "removed"
  }

  return outcome.status === "captured" && outcome.visual.status === "changed" ? "changed" : "new"
}

function describePicture({ outcome }: StoryResult): string | null {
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

/** The picture is of the first mode. Issues that only other modes have are named, because their places can differ. */
async function viewIssues(run: RunRecord, results: readonly StoryResult[], blobs: BlobStore): Promise<IssuesStep> {
  const first = results[0]!
  const places = { blobs, folder: pictureFolder(run.id) }
  const found = results.map((result) => ({ result, violations: listNewViolations(result) }))

  const issues = listNewIssues(results).map((issue) => {
    const having = found.filter(({ violations }) => violations.some(({ rule }) => rule === issue.rule))
    const inPicture = found[0]!.violations.find(({ rule }) => rule === issue.rule)

    return { ...issue, inPicture, having: having.map(({ result }) => result) }
  })

  // Each issue is in at least one of these.
  const pictured = new Set([first, ...issues.flatMap(({ inPicture, having }) => (inPicture ? [] : having.slice(0, 1)))])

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
    issues: issues.map(({ elements, having, help, impact, inPicture, rule, tags }) => {
      const { criterion, level } = readStandard(tags)

      return {
        title: firstLine(help),
        rule: firstLine(rule),
        standard: criterion && [criterion, level].filter(Boolean).join(" "),
        impact,
        html: firstLine(elements[0]?.html ?? ""),
        elements: elements.length,
        boxes: (inPicture?.elements ?? []).flatMap(({ box }) => (box ? [box] : [])),
        onlyIn: inPicture ? null : having.map(({ mode }) => firstLine(mode)).join(", ")
      }
    })
  }
}
