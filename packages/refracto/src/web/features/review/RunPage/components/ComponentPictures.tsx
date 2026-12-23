import type { Change } from "../../../../../review/model.ts"
import { Thumbnail } from "../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { leadShot } from "../../../../shared/state/review.ts"
import { groupByComponent } from "../../changeGroups.ts"
import { useComponentPicturesStyles } from "./ComponentPictures.styles.ts"

export interface ComponentPicturesProps {
  changes: readonly Change[]
  width: number
  height: number
  most?: number
}

/** One picture for each component that changed, in one line. What doesn't fit stays out of sight. */
export function ComponentPictures({ changes, width, height, most }: ComponentPicturesProps) {
  const classes = useComponentPicturesStyles()

  return (
    <span aria-hidden className={classes.pictures} style={{ height }}>
      {groupByComponent(changes)
        .slice(0, most)
        .map(({ title, kind, changes: [first] }) => {
          const shot = first && leadShot(first)

          return (
            <Thumbnail
              key={title}
              picture={shot?.after ?? shot?.before ?? null}
              kind={kind}
              width={width}
              height={height}
            />
          )
        })}
    </span>
  )
}
