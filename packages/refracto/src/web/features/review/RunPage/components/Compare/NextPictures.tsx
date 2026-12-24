import type { Change } from "../../../../../../review/model.ts"
import { leadShot } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"

export interface NextPicturesProps {
  review: Review
  change: Change
}

/** Loads the pictures of the next change while nothing else is loading, so that it opens without a wait. */
export function NextPictures({ review: { ordered }, change }: NextPicturesProps) {
  const next = ordered[ordered.findIndex(({ id }) => id === change.id) + 1]
  const shot = next && leadShot(next)

  return [shot?.after, shot?.before].map(
    (picture) => picture && <link key={picture.url} rel="prefetch" as="image" href={picture.url} />
  )
}
