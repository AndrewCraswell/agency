import { Body1Strong, Button } from "@fluentui/react-components"
import { ArrowCounterclockwise20Regular, ChevronDown20Regular, ChevronRight20Regular } from "@fluentui/react-icons"
import { useId, useState } from "react"
import { listScreenshots } from "../../../../../../review/verdicts.ts"
import { CardGrid } from "../../../../../shared/components/CardGrid/CardGrid.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { Thumbnail } from "../../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { pickDifferent } from "../../../../../shared/pickDifferent.ts"
import { leadShot } from "../../../../../shared/state/review.ts"
import type { ComponentChanges } from "../../../changeGroups.ts"
import type { Review } from "../../../useReview.ts"
import { useDecidedComponentStyles } from "./DecidedComponent.styles.ts"
import { DecidedStory } from "./DecidedStory.tsx"

export interface DecidedComponentProps extends ComponentChanges {
  runId: string
  review: Review
  startsOpen: boolean
}

const MOST_STORIES = 4
const MOST_PICTURES = 5
const STORY_WIDTH = 136

/** One component's stories. At first, only those that look different from each other show. */
export function DecidedComponent({ runId, review, title, kind, changes, startsOpen }: DecidedComponentProps) {
  const classes = useDecidedComponentStyles()
  const id = useId()
  const [choice, setChoice] = useState<boolean | null>(null)
  const [showsAll, setShowsAll] = useState(false)
  const isOpen = choice ?? startsOpen
  const different = pickDifferent(changes)
  const shown = showsAll ? changes : different.slice(0, MOST_STORIES)
  const hiddenCount = changes.length - shown.length

  return (
    <section aria-labelledby={id} className={classes.section}>
      <div className={classes.heading}>
        <Button
          appearance="subtle"
          aria-expanded={isOpen}
          icon={isOpen ? <ChevronDown20Regular /> : <ChevronRight20Regular />}
          className={classes.toggle}
          onClick={() => setChoice(!isOpen)}
        >
          <span className={classes.words}>
            <Body1Strong id={id}>{title}</Body1Strong>
            <Quiet className={classes.count}>{changes.length}</Quiet>
            {!isOpen && (
              <span aria-hidden className={classes.pictures}>
                {different.slice(0, MOST_PICTURES).map((change) => {
                  const shot = leadShot(change)

                  return (
                    <Thumbnail
                      key={change.id}
                      picture={shot?.after ?? shot?.before ?? null}
                      kind={kind}
                      width={58}
                      height={42}
                    />
                  )
                })}
              </span>
            )}
          </span>
        </Button>
        {review.isLive && (
          <Hint label={`Undo ${title}`}>
            <Button
              appearance="subtle"
              icon={<ArrowCounterclockwise20Regular />}
              onClick={() => review.takeBack(listScreenshots(changes))}
            />
          </Hint>
        )}
      </div>
      {isOpen && (
        <div className={classes.stories}>
          <CardGrid minWidth={STORY_WIDTH}>
            {shown.map((change) => (
              <DecidedStory key={change.id} runId={runId} change={change} review={review} />
            ))}
          </CardGrid>
          {hiddenCount > 0 && (
            <Button
              size="small"
              appearance="subtle"
              icon={<ChevronDown20Regular />}
              iconPosition="after"
              className={classes.more}
              onClick={() => setShowsAll(true)}
            >
              Show {hiddenCount} more
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
