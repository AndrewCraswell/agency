import { Body1Strong, Caption1, Spinner } from "@fluentui/react-components"
import { BranchFork20Regular } from "@fluentui/react-icons"
import type { RunSummary } from "../../../../../review/model.ts"
import { CoverLink } from "../../../../shared/components/CoverLink/CoverLink.tsx"
import { PictureStack } from "../../../../shared/components/PictureStack/PictureStack.tsx"
import { PullRequestLink } from "../../../../shared/components/PullRequestLink/PullRequestLink.tsx"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { RunFact } from "./RunFact.tsx"
import { useRunTitleStyles } from "./RunTitle.styles.ts"

export interface RunTitleProps {
  run: RunSummary
}

export function RunTitle({ run: { id, title, branch, outcome, preview, pullRequest } }: RunTitleProps) {
  const classes = useRunTitleStyles()

  return (
    <span className={classes.root}>
      {preview.length > 0 ? (
        <PictureStack changes={preview} status={outcome === "unchanged" ? "passed" : undefined} />
      ) : (
        <span className={classes.icon}>
          {outcome === "capturing" ? (
            <Spinner size="tiny" aria-hidden />
          ) : (
            <StatusIcon status={outcome === "failed" ? "error" : "passed"} />
          )}
        </span>
      )}
      <span className={classes.words}>
        <CoverLink address={{ to: "/runs/$runId", params: { runId: id } }}>
          <Body1Strong block className={classes.title}>
            {title}
          </Body1Strong>
        </CoverLink>
        <span className={classes.source}>
          {pullRequest && (
            <Caption1 wrap={false} className={classes.pullRequest}>
              <PullRequestLink pullRequest={pullRequest} />
            </Caption1>
          )}
          <RunFact icon={BranchFork20Regular}>
            <Caption1>{branch}</Caption1>
          </RunFact>
        </span>
      </span>
    </span>
  )
}
