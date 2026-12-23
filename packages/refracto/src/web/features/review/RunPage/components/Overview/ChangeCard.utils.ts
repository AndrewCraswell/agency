import type { ReviewGroupId } from "../../../../../shared/state/review.ts"

/** The more a change matters, the larger its card. */
export const cardSizes: Record<ReviewGroupId, { width: number; height: number }> = {
  attention: { width: 340, height: 224 },
  change: { width: 250, height: 168 },
  flaky: { width: 250, height: 132 },
  known: { width: 250, height: 132 },
  done: { width: 200, height: 116 }
}
