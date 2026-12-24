import type { Shot } from "../../review/model.ts"
import { formatPercent } from "./format.ts"

type Mode = Record<"size" | "theme", string>

/** Takes the label of a mode apart, such as "Dark, 1280 × 800". */
export function splitMode({ label }: Pick<Shot, "label">): Mode {
  const [theme = "", size = ""] = label.split(", ")

  return { theme, size }
}

/** Says in a word what happened in one mode: how much changed, or why there is no number for it. */
export function describeShot(shot: Shot): string {
  const { isChanged, toDecide, isFromEarlierRun, isRemoved, isBeforeMissing, hasFailed, before, percent } = shot

  if (!isChanged && toDecide === "issues") {
    return "New issue"
  }

  if (!isChanged && toDecide === "picture" && !hasFailed) {
    return "New baseline"
  }

  if (!isChanged && toDecide === null) {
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
