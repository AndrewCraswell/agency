import { uniq } from "es-toolkit"
import type { Change, Shot } from "../../review/model.ts"
import { formatPercent } from "./format.ts"

type Mode = Record<"size" | "theme", string>

/** Takes the label of a mode apart, such as "Dark, 1280 × 800". */
export function splitMode({ label }: Pick<Shot, "label">): Mode {
  const [theme = "", size = ""] = label.split(", ")

  return { theme, size }
}

/** Says in a word what happened in one mode: how much changed, or why there is no number for it. */
export function describeShot(shot: Shot): string {
  const { isChanged, isFromEarlierRun, isRemoved, isBeforeMissing, hasFailed, before, percent } = shot

  if (!isChanged) {
    return isFromEarlierRun ? "Not captured" : "No change"
  }

  if (isRemoved) {
    return "Removed"
  }

  if (percent) {
    return formatPercent(percent)
  }

  if (hasFailed) {
    return "Failed"
  }

  if (isBeforeMissing) {
    return "Can’t compare"
  }

  return before ? "Changed" : "New"
}

/** Says which modes a change is in, such as "Dark only". Returns null when it is in all of them. */
export function describeModes({ status, shots }: Pick<Change, "shots" | "status">): string | null {
  // Examples of a wider change come from different stories, so they say nothing about the modes of one.
  if (shots.some(({ example }) => example)) {
    return null
  }

  if (status !== "changed") {
    return status === "new" ? "New" : "Removed"
  }

  const changed = shots.filter(({ isChanged }) => isChanged)
  const others = shots.filter(({ isChanged }) => !isChanged)

  if (changed.length === 0 || others.length === 0) {
    return null
  }

  return (
    describeShared("theme", changed, others) ??
    describeShared("size", changed, others) ??
    `${changed.length} of ${shots.length} modes`
  )
}

/** Names the theme or size that every changed mode has, and none of the others. */
function describeShared(part: keyof Mode, changed: readonly Shot[], others: readonly Shot[]): string | null {
  const [shared, ...rest] = uniq(changed.map((shot) => splitMode(shot)[part]))
  const isShared = shared && rest.length === 0 && others.every((shot) => splitMode(shot)[part] !== shared)

  return isShared ? `${shared} only` : null
}
