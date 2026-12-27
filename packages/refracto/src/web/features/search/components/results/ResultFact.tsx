import { Caption1, mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useResultFactStyles } from "./ResultFact.styles.ts"

export interface ResultFactProps {
  icon?: ReactNode
  /** Gets shorter when there isn't enough space for everything. */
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
      <Caption1 wrap={false} truncate>
        {children}
      </Caption1>
    </span>
  )
}
