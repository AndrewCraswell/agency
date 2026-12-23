import { Card, mergeClasses } from "@fluentui/react-components"
import type { IssueFix } from "../../../../../review/model.ts"
import { useCodeFixStyles } from "./CodeFix.styles.ts"

export interface CodeFixProps {
  fix: IssueFix
}

/** The line to change, before and after. */
export function CodeFix({ fix }: CodeFixProps) {
  const classes = useCodeFixStyles()

  return (
    <Card appearance="outline" size="small" className={classes.card}>
      <del className={mergeClasses(classes.line, classes.removed)}>
        <span aria-hidden className={classes.removedSign}>
          −
        </span>
        <span className={classes.code}>{fix.remove}</span>
      </del>
      <ins className={mergeClasses(classes.line, classes.added)}>
        <span aria-hidden className={classes.addedSign}>
          +
        </span>
        <span className={classes.code}>{fix.add}</span>
      </ins>
    </Card>
  )
}
