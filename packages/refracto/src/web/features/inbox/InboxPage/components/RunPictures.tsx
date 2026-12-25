import { Button } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { partition } from "es-toolkit"
import type { RunDetails } from "../../../../../review/model.ts"
import { NO_DECISIONS } from "../../../../../review/verdicts.ts"
import { PictureSheet, sheetOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { useSize } from "../../../../shared/hooks/useSize.ts"
import { pickDifferent } from "../../../../shared/pickDifferent.ts"
import { isWaiting, leadShot } from "../../../../shared/state/review.ts"
import { useLightTableStyles } from "./lightTable.styles.ts"
import { useRunPicturesStyles } from "./RunPictures.styles.ts"

export interface RunPicturesProps {
  run: RunDetails
}

const WIDE = 760
const ROW_HEIGHT = 160
const MOST_ROWS = 3
const PADDING = 28
const GAP = 24

/** The pictures of a run that say the most, for a conversation about all of it. Each one opens its story. */
export function RunPictures({ run }: RunPicturesProps) {
  const tableClasses = useLightTableStyles()
  const classes = useRunPicturesStyles()
  const navigate = useNavigate()
  const [ref, { width, height }] = useSize<HTMLElement>()
  const columns = width > WIDE ? 3 : 2
  const rows = Math.max(1, Math.min(MOST_ROWS, Math.floor(height / ROW_HEIGHT)))
  const [open, others] = partition(pickDifferent(run.changes), (change) => isWaiting(change, NO_DECISIONS))

  return (
    <section ref={ref} aria-label="Pictures in this run" className={tableClasses.table}>
      {width > 0 && (
        <div
          className={classes.grid}
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`
          }}
        >
          {[...open, ...others].slice(0, columns * rows).map((change) => {
            const shot = leadShot(change)
            const sheet = shot && sheetOf(shot)

            return (
              sheet && (
                <Button
                  key={change.id}
                  appearance="transparent"
                  aria-label={`${change.title} ${change.subtitle}`}
                  className={classes.picture}
                  onClick={() =>
                    navigate({ to: "/runs/$runId/$changeId", params: { runId: run.id, changeId: change.id } })
                  }
                >
                  <PictureSheet
                    {...sheet}
                    width={(width - 2 * PADDING - GAP * (columns - 1)) / columns}
                    height={(height - 2 * PADDING - GAP * (rows - 1)) / rows}
                    maxScale={1.4}
                  />
                </Button>
              )
            )
          })}
        </div>
      )}
    </section>
  )
}
