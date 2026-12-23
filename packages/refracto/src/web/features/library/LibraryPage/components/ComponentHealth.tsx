import { plural } from "../../../../../plural.ts"
import type { ComponentSummary } from "../../../../../review/model.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { useComponentHealthStyles } from "./ComponentHealth.styles.ts"

export interface ComponentHealthProps {
  component: ComponentSummary
  /** Show a checkmark when there is nothing to fix. */
  showsPassed?: boolean
}

/** Whether a component has open issues, or a story that changes on its own. */
export function ComponentHealth({ component, showsPassed = false }: ComponentHealthProps) {
  const classes = useComponentHealthStyles()
  const { issueCount, hasFlakyStory } = component

  if (issueCount === 0 && !hasFlakyStory) {
    return showsPassed ? (
      <span className={classes.icon}>
        <StatusIcon status="passed" aria-label="No open issues" />
      </span>
    ) : null
  }

  return (
    <span className={classes.root}>
      {issueCount > 0 && (
        <span className={classes.icon}>
          <Hint label={plural(issueCount, "accessibility issue")}>
            <StatusIcon status="warning" />
          </Hint>
        </span>
      )}
      {hasFlakyStory && (
        <span className={classes.icon}>
          <Hint label="Has a flaky story">
            <StatusIcon status="flaky" />
          </Hint>
        </span>
      )}
    </span>
  )
}
