import type { Change } from "../../../../review/model.ts"
import { leadShot } from "../../state/review.ts"
import { tintOf } from "../../surfaces.ts"
import { PictureSheet, sheetOf } from "../PictureSheet/PictureSheet.tsx"
import { usePictureStackStyles } from "./PictureStack.styles.ts"

export interface PictureStackProps {
  changes: readonly Change[]
}

const MOST_PICTURES = 3
const STEP = 14

/** A few pictures from a run, stacked like prints. */
export function PictureStack({ changes }: PictureStackProps) {
  const classes = usePictureStackStyles()

  return (
    <span aria-hidden className={classes.stack}>
      {changes.slice(0, MOST_PICTURES).map((change, index) => {
        const { id, kind } = change
        const shot = leadShot(change)
        const sheet = shot && sheetOf(shot)

        return (
          <span
            key={id}
            className={classes.print}
            style={{ left: index * STEP, background: tintOf(kind), zIndex: MOST_PICTURES - index }}
          >
            {sheet && <PictureSheet picture={sheet.picture} width={46} height={34} className={classes.sheet} />}
          </span>
        )
      })}
    </span>
  )
}
