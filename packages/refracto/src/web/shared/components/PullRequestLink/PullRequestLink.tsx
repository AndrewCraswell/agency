import { Link } from "@fluentui/react-components"
import type { RunSummary } from "../../../../review/model.ts"

export interface PullRequestLinkProps {
  pullRequest: NonNullable<RunSummary["pullRequest"]>
}

export function PullRequestLink({ pullRequest: { number, url } }: PullRequestLinkProps) {
  return url ? (
    <Link inline href={url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
      PR #{number}
    </Link>
  ) : (
    <>PR #{number}</>
  )
}
