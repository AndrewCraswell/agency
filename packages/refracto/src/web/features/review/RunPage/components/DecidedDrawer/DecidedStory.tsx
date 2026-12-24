import { Body1, Button, mergeClasses } from "@fluentui/react-components"
import { ArrowCounterclockwise20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { Change } from "../../../../../../review/model.ts"
import { listScreenshots } from "../../../../../../review/verdicts.ts"
import { Desk } from "../../../../../shared/components/Desk/Desk.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { MissingPicture } from "../../../../../shared/components/MissingPicture/MissingPicture.tsx"
import { PictureSheet } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { leadShot } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { useDecidedStoryStyles } from "./DecidedStory.styles.ts"

export interface DecidedStoryProps {
  runId: string
  change: Change
  review: Review
}

export function DecidedStory({ runId, change, review }: DecidedStoryProps) {
  const classes = useDecidedStoryStyles()
  const navigate = useNavigate()
  const { id, title, subtitle, kind } = change
  const shot = leadShot(change)
  const picture = shot?.after ?? shot?.before

  return (
    <div className={mergeClasses(classes.tile, classes.quiet)}>
      <Button
        appearance="transparent"
        className={classes.open}
        onClick={() => navigate({ to: "/runs/$runId/$changeId", params: { runId, changeId: id } })}
      >
        <Desk kind={kind} height={92} className={classes.desk}>
          {picture ? (
            <PictureSheet picture={picture} width={112} height={68} className={classes.sheet} />
          ) : (
            <MissingPicture />
          )}
        </Desk>
        <Body1 wrap={false} truncate>
          {subtitle}
        </Body1>
      </Button>
      {review.isLive && (
        <Hint label={`Undo ${title} ${subtitle}`}>
          <Button
            size="small"
            icon={<ArrowCounterclockwise20Regular />}
            className={mergeClasses("undo-story", classes.undo)}
            onClick={() => review.takeBack(listScreenshots([change]))}
          />
        </Hint>
      )}
    </div>
  )
}
