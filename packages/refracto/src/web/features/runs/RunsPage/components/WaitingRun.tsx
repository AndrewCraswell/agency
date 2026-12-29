import { Button, Card, mergeClasses, Subtitle1 } from "@fluentui/react-components"
import { BranchFork20Regular, Library20Regular } from "@fluentui/react-icons"
import { useId } from "react"
import { plural } from "../../../../../plural.ts"
import type { RunSummary } from "../../../../../review/model.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { sheetsOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useOpenReview } from "../../../../shared/hooks/useOpenReview.ts"
import { tintOf } from "../../../../shared/surfaces.ts"
import { RunFact } from "./RunFact.tsx"
import { useWaitingRunStyles } from "./WaitingRun.styles.ts"

export interface WaitingRunProps {
  run: RunSummary
}

const PLACES = [
  { left: "50%", top: "58%", width: 116, height: 76, maxWidth: "80%", rotation: 0 },
  { left: "38%", top: "38%", width: 88, height: 58, maxWidth: "60%", rotation: -5 },
  { left: "62%", top: "38%", width: 88, height: 58, maxWidth: "60%", rotation: 5 }
]

/** A review that can wait for the first one. */
export function WaitingRun({ run }: WaitingRunProps) {
  const classes = useWaitingRunStyles()
  const ageOf = useAge()
  const { link } = useOpenReview(run)
  const cover = useCoverLinkStyles()
  const titleId = useId()
  const age = ageOf(run.startedAt)

  return (
    <Card aria-label={run.title} focusMode="off" className={mergeClasses(cover.card, classes.card)}>
      <span className={classes.pictures} style={{ background: tintOf(run.preview[0]?.kind ?? "Actions") }}>
        <PictureSpread
          sheets={sheetsOf(run.preview).map(({ picture }) => ({ picture }))}
          places={PLACES}
          sheetClassName={classes.sheet}
        />
      </span>
      <div className={classes.words}>
        <Subtitle1 as="h3" id={titleId} className={classes.title}>
          {run.title}
        </Subtitle1>
        <Quiet>{run.author ? `${run.author.name}, ${inSentence(age)}` : age}</Quiet>
        <span className={classes.fact}>
          <RunFact icon={BranchFork20Regular}>{run.branch}</RunFact>
        </span>
        <span className={classes.space} />
        <span className={classes.end}>
          <span className={classes.fact}>
            <RunFact icon={Library20Regular}>{plural(run.storyCount, "story", "stories")}</RunFact>
          </span>
          <Button as="a" {...link} aria-describedby={titleId} className={cover.button}>
            Review
          </Button>
        </span>
      </div>
    </Card>
  )
}
