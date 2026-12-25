import { Link } from "@fluentui/react-components"
import { BranchRequest20Regular } from "@fluentui/react-icons"
import type { RunSummary } from "../../../../review/model.ts"
import { usePullRequestLinkStyles } from "./PullRequestLink.styles.ts"

export interface PullRequestLinkProps {
  pullRequest: NonNullable<RunSummary["pullRequest"]>
  /** On a colored surface, where a blue link would be hard to read. */
  isOnColor?: boolean
  /** Stands on its own instead of in a sentence, so an icon says what it is. */
  hasIcon?: boolean
}

export function PullRequestLink(props: PullRequestLinkProps) {
  const { pullRequest, isOnColor = false, hasIcon = false } = props
  const classes = usePullRequestLinkStyles()
  const { number, url } = pullRequest

  const words = (
    <>
      {hasIcon && <BranchRequest20Regular className={classes.icon} />}
      PR #{number}
    </>
  )

  return url ? (
    <Link
      inline={!hasIcon}
      appearance={isOnColor ? "subtle" : "default"}
      href={url}
      target="_blank"
      rel="noreferrer"
      className={hasIcon ? classes.withIcon : undefined}
      onClick={(event) => event.stopPropagation()}
    >
      {words}
    </Link>
  ) : (
    <span className={hasIcon ? classes.withIcon : undefined}>{words}</span>
  )
}
