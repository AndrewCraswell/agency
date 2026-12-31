import { isEqual, sortBy } from "es-toolkit"
import type { Change, Picture, RunDetails, Shot } from "../../../review/model.ts"
import { countScreenshots, listScreenshots, type Screenshot } from "../../../review/verdicts.ts"
import type { Draft } from "./drafts.ts"

/**
 * Brings decisions that someone hasn't sent yet to a newer run, for every screenshot that is exactly the same there. All
 * others need a new look. What they already decided in the newer run stays.
 */
export function moveDraft(
  draft: Draft,
  from: Pick<RunDetails, "changes">,
  to: Pick<RunDetails, "changes">,
  own: Draft
): Draft {
  const earlier = new Map(listScreenshots(from.changes).map((screenshot) => [keyOf(screenshot), screenshot]))

  const same = listScreenshots(to.changes).filter((screenshot) => {
    const other = earlier.get(keyOf(screenshot))

    return other !== undefined && isSame(screenshot, other)
  })

  const verdicts = { ...own.verdicts }
  const acceptedIssues = { ...own.acceptedIssues }

  for (const change of to.changes) {
    // A reason counts for the whole story, so it only fits when every mode that has the issue is the same.
    const isStillRight = (issueId: string) =>
      change.shots
        .filter(({ id }) => change.issues.some((issue) => issue.id === issueId && issue.states[id] === "new"))
        .every((shot) => same.some((screenshot) => screenshot.shot === shot))

    const reasons = Object.entries({ ...draft.acceptedIssues[change.id] }).filter(([issueId]) => isStillRight(issueId))

    if (reasons.length > 0) {
      acceptedIssues[change.id] = { ...Object.fromEntries(reasons), ...acceptedIssues[change.id] }
    }
  }

  for (const { change, shot } of same) {
    const verdict = draft.verdicts[change.id]?.[shot.id]
    const reasons = acceptedIssues[change.id] ?? {}

    // An approval needs a reason for each new issue. When one of those didn't fit anymore, someone has to look again.
    const isComplete = verdict !== "approved" || listNewIssues(change, shot).every(({ id }) => reasons[id])

    if (verdict !== undefined && isComplete) {
      verdicts[change.id] = { [shot.id]: verdict, ...verdicts[change.id] }
    }
  }

  const { note, mentions, guests } = own.note ? own : draft
  const next = { ...own, verdicts, acceptedIssues, note, mentions, guests }

  return { ...next, counts: countScreenshots(to.changes, next) }
}

function keyOf({ change, shot }: Screenshot): string {
  return `${change.id} ${shot.id}`
}

/** A story that failed can fail in another way, and one change that many screenshots share can cover others now. */
function isSame({ change, shot }: Screenshot, other: Screenshot): boolean {
  return (
    change.size === null &&
    other.change.size === null &&
    !shot.hasFailed &&
    !other.shot.hasFailed &&
    !lacksPicture(shot) &&
    !lacksPicture(other.shot) &&
    shot.toDecide === other.shot.toDecide &&
    isSamePicture(shot.before, other.shot.before) &&
    isSamePicture(shot.after, other.shot.after) &&
    isEqual(listNewIssues(change, shot), listNewIssues(other.change, other.shot))
  )
}

/** A new or removed story has only one picture. When another one is gone, nothing says what was on it. */
function lacksPicture({ after, isBeforeMissing = false, isRemoved = false }: Shot): boolean {
  return isBeforeMissing || (after === null && !isRemoved)
}

/** The address of a picture comes from what is on it. */
function isSamePicture(picture: Picture | null, other: Picture | null): boolean {
  return picture?.url === other?.url
}

/** The same rule can be broken by other elements, even when the picture is the same. */
function listNewIssues({ issues }: Change, { id }: Shot) {
  return sortBy(
    issues
      .filter(({ states }) => states[id] === "new")
      .map((issue) => ({ id: issue.id, element: issue.element, canAccept: issue.canAccept, boxes: issue.boxes[id] })),
    ["id"]
  )
}
