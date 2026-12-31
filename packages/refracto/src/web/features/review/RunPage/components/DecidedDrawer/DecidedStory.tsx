import { Body1, Button, mergeClasses } from "@fluentui/react-components"
import { ArrowCounterclockwise20Regular } from "@fluentui/react-icons"
import { leadShot } from "../../../../../../review/leadShot.ts"
import type { Change, StoryRow } from "../../../../../../review/model.ts"
import { Desk } from "../../../../../shared/components/Desk/Desk.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { MissingPicture } from "../../../../../shared/components/MissingPicture/MissingPicture.tsx"
import { PictureSheet } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { usePageLink } from "../../../../../shared/hooks/usePageLink.ts"
import { useDecidedStoryStyles } from "./DecidedStory.styles.ts"

export interface DecidedStoryProps {
  runId: string
  change: Change | StoryRow
  onUndo: (() => void) | undefined
}

export function DecidedStory({ runId, change, onUndo }: DecidedStoryProps) {
  const classes = useDecidedStoryStyles()
  const { id, title, subtitle, kind } = change
  const link = usePageLink({ to: "/runs/$runId/$changeId", params: { runId, changeId: id } })
  const shot = "shots" in change ? leadShot(change) : null
  const picture = "picture" in change ? change.picture : (shot?.after ?? shot?.before)

  return (
    <div className={mergeClasses(classes.tile, classes.quiet)}>
      <Button as="a" {...link} appearance="transparent" className={classes.open}>
        <Desk kind={kind} height={92} className={classes.desk}>
          {picture ? (
            <PictureSheet picture={picture} width={112} height={68} className={classes.sheet} />
          ) : (
            <MissingPicture />
          )}
        </Desk>
        <Body1>{subtitle}</Body1>
      </Button>
      {onUndo && (
        <Hint label={`Undo ${title} ${subtitle}`}>
          <Button
            size="small"
            icon={<ArrowCounterclockwise20Regular />}
            className={mergeClasses("undo-story", classes.undo)}
            onClick={onUndo}
          />
        </Hint>
      )}
    </div>
  )
}
