import { Body1Strong, Button, mergeClasses, SearchBox } from "@fluentui/react-components"
import { PersonAdd20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { RunDetails, RunSummary } from "../../../../../review/model.ts"
import { Hint } from "../../Hint/Hint.tsx"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { SaveSpot } from "../../SaveSpot/SaveSpot.tsx"
import { AddReviewer } from "./AddReviewer.tsx"
import { ReviewerGroup } from "./ReviewerGroup.tsx"
import { useReviewerListStyles } from "./ReviewerList.styles.ts"

export interface ReviewerListProps {
  run: RunDetails | RunSummary
}

const SEARCHABLE_COUNT = 9

/** Everyone who was asked to review a run, and what they said. While it is in review, more people can be asked. */
export function ReviewerList({ run }: ReviewerListProps) {
  const classes = useReviewerListStyles()
  const [isAdding, setIsAdding] = useState(false)
  const [search, setSearch] = useState("")
  /** Someone who moved to the other group, where the keyboard has to follow. */
  const [movedId, setMovedId] = useState<string | null>(null)
  const isLive = run.outcome === "review"
  const isLong = run.reviewers.length >= SEARCHABLE_COUNT
  const text = search.trim().toLowerCase()
  const found = run.reviewers.filter(({ person }) => person.name.toLowerCase().includes(text))
  const group = { run, movedId, onMove: setMovedId }

  return (
    <SaveSpot isInset>
      {(message) => (
        <div className={classes.root}>
          <span className={classes.heading}>
            <Body1Strong as="h3" className={classes.title}>
              Reviewers
            </Body1Strong>
            {isLive && !isAdding && (
              <Hint label="Add a reviewer">
                <Button
                  appearance="subtle"
                  icon={<PersonAdd20Regular />}
                  className={classes.add}
                  onClick={() => setIsAdding(true)}
                />
              </Hint>
            )}
          </span>
          {message}
          {isAdding && <AddReviewer run={run} onDone={() => setIsAdding(false)} />}
          {isLong && !isAdding && (
            <SearchBox
              aria-label="Find a reviewer"
              placeholder="Find a reviewer"
              value={search}
              className={classes.search}
              onChange={(_, { value }) => setSearch(value)}
            />
          )}
          {run.reviewers.length === 0 && <Quiet>Nobody has been asked yet.</Quiet>}
          {run.reviewers.length > 0 && (
            <div className={mergeClasses(classes.groups, isLong && classes.scrolling)}>
              <ReviewerGroup {...group} title="Required" reviewers={found.filter(({ isOptional }) => !isOptional)} />
              <ReviewerGroup {...group} title="Optional" reviewers={found.filter(({ isOptional }) => isOptional)} />
              {found.length === 0 && <Quiet>Nobody here is called “{search.trim()}”</Quiet>}
            </div>
          )}
        </div>
      )}
    </SaveSpot>
  )
}
