import type { FluentIcon } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import { useRunFactStyles } from "./RunFact.styles.ts"

export interface RunFactProps {
  icon: FluentIcon
  children: ReactNode
}

/** Something about a run in a few words, such as its branch. */
export function RunFact({ icon: Icon, children }: RunFactProps) {
  const classes = useRunFactStyles()

  return (
    <span className={classes.root}>
      <Icon className={classes.icon} />
      {children}
    </span>
  )
}
