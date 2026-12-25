import type { Screenshot } from "../../../../../../review/verdicts.ts"
import { findNext } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"

export interface NextPicturesProps {
  review: Review
  current: Screenshot
}

/** Loads the next screenshot to decide on while nothing else is loading, so that it opens without a wait. */
export function NextPictures({ review: { ordered, open }, current }: NextPicturesProps) {
  const shot = findNext(ordered, current, open)?.shot

  const { after, before } = shot?.compared ?? shot ?? {}

  return [after, before].map(
    (picture) => picture && <link key={picture.url} rel="prefetch" as="image" href={picture.url} />
  )
}
