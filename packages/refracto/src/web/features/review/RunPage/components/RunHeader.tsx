import { Avatar } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import type { ReactNode } from "react"
import type { RunDetails, RunSummary } from "../../../../../review/model.ts"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { PullRequestLink } from "../../../../shared/components/PullRequestLink/PullRequestLink.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Reviewers } from "../../../../shared/components/Reviewers/Reviewers.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { CommentsButton } from "./Comments/CommentsButton.tsx"
import { useRunHeaderStyles } from "./RunHeader.styles.ts"
import { RunMenu } from "./RunMenu.tsx"

export interface RunHeaderProps {
  run: RunDetails | RunSummary
  /** Runs with nothing to decide have no comments and no reviewers. */
  isInReview?: boolean
  /** What is left to do for this person. */
  actions?: ReactNode
}

export const BACK_TO_RUNS = { to: "/runs", label: "Back to runs" } as const

const NARROW_QUERY = "(max-width: 1240px)"

/** The name of a run, how it is going, who started it, what people said about it, and who reviews it. */
export function RunHeader({ run, isInReview = false, actions }: RunHeaderProps) {
  const classes = useRunHeaderStyles()
  const ageOf = useAge()
  const isNarrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false })
  const { author, pullRequest, startedAt } = run

  return (
    <DetailHeader
      back={BACK_TO_RUNS}
      title={
        <div className={classes.name}>
          <RunMenu run={run} />
          <OutcomeBadge outcome={run.outcome} />
        </div>
      }
      facts={
        <div className={classes.facts}>
          {author && <Avatar aria-hidden name={author.name} size={20} color="colorful" />}
          {author && <span className={classes.author}>{author.name}</span>}
          <Quiet className={classes.age}>{ageOf(startedAt)}</Quiet>
          {pullRequest && <PullRequestLink hasIcon pullRequest={pullRequest} />}
        </div>
      }
      actions={
        isInReview ? (
          <span className={classes.people}>
            <CommentsButton runId={run.id} />
            <Reviewers run={run} most={isNarrow ? 2 : 3} />
            {actions}
          </span>
        ) : (
          actions
        )
      }
    />
  )
}
