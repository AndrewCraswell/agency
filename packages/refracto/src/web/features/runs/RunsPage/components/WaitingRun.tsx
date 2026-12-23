import { Button, Card, Subtitle1 } from "@fluentui/react-components"
import type { RunSummary } from "../../../../../review/model.ts"
import { sheetsOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useOpenReview } from "../../../../shared/hooks/useOpenReview.ts"
import { describeSize } from "../../../../shared/state/review.ts"
import { tintOf } from "../../../../shared/surfaces.ts"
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
      <span className={classes.pictures} style={{ background: tintOf(run.preview[0]?.kind ?? "Actions") }}>
        <PictureSpread
          sheets={sheetsOf(run.preview).map(({ picture }) => ({ picture }))}
          places={PLACES}
          sheetClassName={classes.sheet}
        />
      </span>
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
