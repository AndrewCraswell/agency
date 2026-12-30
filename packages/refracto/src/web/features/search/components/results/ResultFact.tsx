import { Caption1, mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useResultFactStyles } from "./ResultFact.styles.ts"

export interface ResultFactProps {
  icon?: ReactNode
  /** Wraps when there isn't enough space for all of it. */
  isLong?: boolean
  /** Left out on a phone. */
  isExtra?: boolean
  children: ReactNode
}

export function ResultFact({ icon, isLong = false, isExtra = false, children }: ResultFactProps) {
  const classes = useResultFactStyles()

  return (
    <span className={mergeClasses(classes.fact, isLong && classes.long, isExtra && classes.extra)}>
      {icon && (
        <span aria-hidden className={classes.icon}>
          {icon}
        </span>
      )}
      <Caption1>{children}</Caption1>
    </span>
  )
}
