import { Button, Caption1Strong } from "@fluentui/react-components"
import { ChevronDown20Regular } from "@fluentui/react-icons"
import { useId, useState } from "react"
import type { Reviewer, RunDetails, RunSummary } from "../../../../../review/model.ts"
import { useMe } from "../../../hooks/useMe.ts"
import { AvatarStack } from "../../AvatarStack/AvatarStack.tsx"
import { sortReviewers } from "../Reviewers.utils.ts"
import { useReviewerGroupStyles } from "./ReviewerGroup.styles.ts"
import { ReviewerRow } from "./ReviewerRow.tsx"

export interface ReviewerGroupProps {
  run: RunDetails | RunSummary
  title: string
  reviewers: readonly Reviewer[]
  /** Who just moved here from the other group. */
  movedId: string | null
  onMove: (personId: string) => void
}

const LONG = 6
const LEAST_FOLDED = 3

/** Many people who approved fold into one line, so that the ones who are still needed stay in sight. */
export function ReviewerGroup({ run, title, reviewers, movedId, onMove }: ReviewerGroupProps) {
  const classes = useReviewerGroupStyles()
  const id = useId()
  const { me } = useMe()
  const [showsAll, setShowsAll] = useState(false)
  const sorted = sortReviewers(reviewers, me?.id)
  const approved = sorted.filter(({ state }) => state === "approved")
  const isFolded = sorted.length > LONG && approved.length >= LEAST_FOLDED && !showsAll
  const shown = isFolded ? sorted.filter(({ state }) => state !== "approved") : sorted

  if (sorted.length === 0) {
    return null
  }

  return (
    <section>
      <Caption1Strong as="h4" id={id} className={classes.title}>
        {title}
      </Caption1Strong>
      <ul aria-labelledby={id} className={classes.list}>
        {shown.map((reviewer) => (
          <ReviewerRow
            key={reviewer.person.id}
            run={run}
            reviewer={reviewer}
            hasFocus={reviewer.person.id === movedId}
            onMove={() => onMove(reviewer.person.id)}
          />
        ))}
      </ul>
      {isFolded && (
        <Button
          appearance="subtle"
          icon={<ChevronDown20Regular />}
          iconPosition="after"
          className={classes.fold}
          onClick={() => setShowsAll(true)}
        >
          <span className={classes.foldText}>
            <AvatarStack people={approved.map(({ person }) => person)} />
            {approved.length} approved
          </span>
        </Button>
      )}
    </section>
  )
}
