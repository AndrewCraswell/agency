import { Body1 } from "@fluentui/react-components"
import type { IssueLevel as Level } from "../../../../review/model.ts"
import { useIssueLevelStyles } from "./IssueLevel.styles.ts"
import { levels } from "./levels.tsx"

export interface IssueLevelProps {
  level: Level
}

export function IssueLevel({ level }: IssueLevelProps) {
  const classes = useIssueLevelStyles()

  return (
    <span className={classes.root}>
      <span aria-hidden className={classes.icon}>
        {levels[level].icon}
      </span>
      <Body1>{level}</Body1>
    </span>
  )
}
