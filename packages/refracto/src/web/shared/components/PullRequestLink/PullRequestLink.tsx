import { Link } from "@fluentui/react-components"
import type { RunSummary } from "../../../../review/model.ts"

export interface PullRequestLinkProps {
  pullRequest: NonNullable<RunSummary["pullRequest"]>
  /** On a colored surface, where a blue link would be hard to read. */
  isOnColor?: boolean
}

export function PullRequestLink({ pullRequest: { number, url }, isOnColor = false }: PullRequestLinkProps) {
  return url ? (
    <Link
      inline
      appearance={isOnColor ? "subtle" : "default"}
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => event.stopPropagation()}
    >
      PR #{number}
    </Link>
  ) : (
    <>PR #{number}</>
  )
}
