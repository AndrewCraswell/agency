import { leadShot } from "../../../../review/leadShot.ts"
import type { Change } from "../../../../review/model.ts"
import { tintOf } from "../../surfaces.ts"
import { PictureSheet, sheetOf } from "../PictureSheet/PictureSheet.tsx"
import { StatusIcon, type Status } from "../StatusIcon/StatusIcon.tsx"
import { usePictureStackStyles } from "./PictureStack.styles.ts"

export interface PictureStackProps {
  changes: readonly Change[]
  /** An icon on the corner of the pictures. */
  status?: Status | undefined
}

const MOST_PICTURES = 3
const PRINT_WIDTH = 56
const STEP = 14

/** A few pictures from a run, stacked like prints. */
export function PictureStack({ changes, status }: PictureStackProps) {
  const classes = usePictureStackStyles()
  const shown = changes.slice(0, MOST_PICTURES)

  return (
    <span aria-hidden className={classes.stack}>
      {shown.map((change, index) => {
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
      {status && (
        <span className={classes.status} style={{ left: PRINT_WIDTH + (shown.length - 1) * STEP }}>
          <StatusIcon status={status} fontSize={16} />
        </span>
      )}
    </span>
  )
}
