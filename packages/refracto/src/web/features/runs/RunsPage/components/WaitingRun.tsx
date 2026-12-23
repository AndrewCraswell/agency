import { Button, Card, Subtitle1 } from "@fluentui/react-components"
import type { RunSummary } from "../../../../../review/model.ts"
import { PictureSheet, sheetOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { describeSize, leadShot } from "../../../../shared/state/review.ts"
import { tintOf } from "../../../../shared/surfaces.ts"
import { useOpenReview } from "./useOpenReview.ts"
import { useWaitingRunStyles } from "./WaitingRun.styles.ts"

export interface WaitingRunProps {
  run: RunSummary
}

const PLACES = [
  { left: "50%", top: "58%", width: 116, height: 76, rotation: 0 },
  { left: "38%", top: "38%", width: 88, height: 58, rotation: -5 },
  { left: "62%", top: "38%", width: 88, height: 58, rotation: 5 }
]

/** A review that can wait for the first one. */
export function WaitingRun({ run }: WaitingRunProps) {
  const classes = useWaitingRunStyles()
  const ageOf = useAge()
  const { openRun, openNext } = useOpenReview(run)
  const age = ageOf(run.startedAt)

  return (
    <Card aria-label={run.title} focusMode="off" className={classes.card} onClick={openRun}>
      <div aria-hidden className={classes.pictures} style={{ background: tintOf(run.preview[0]?.kind ?? "Actions") }}>
        {run.preview.slice(0, PLACES.length).map((change, index) => {
          const { left, top, width, height, rotation } = PLACES[index]!
          const shot = leadShot(change)
          const sheet = shot && sheetOf(shot)

          return (
            sheet && (
              <span
                key={change.id}
                className={classes.place}
                style={{
                  left,
                  top,
                  transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                  zIndex: PLACES.length - index
                }}
              >
                <PictureSheet picture={sheet.picture} width={width} height={height} className={classes.sheet} />
              </span>
            )
          )
        })}
      </div>
      <div className={classes.words}>
        <Subtitle1 as="h3" wrap={false} truncate className={classes.title}>
          {run.title}
        </Subtitle1>
        <Quiet>{run.author ? `${run.author.name}, ${inSentence(age)}` : age}</Quiet>
        <span className={classes.space} />
        <span className={classes.end}>
          <Quiet isTruncated>{describeSize(run)}</Quiet>
          <Button
            onClick={(event) => {
              event.stopPropagation()
              void openNext()
            }}
          >
            Review
          </Button>
        </span>
      </div>
    </Card>
  )
}
