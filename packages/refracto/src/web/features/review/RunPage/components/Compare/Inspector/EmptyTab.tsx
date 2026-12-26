import { Body1, Subtitle2 } from "@fluentui/react-components"
import type { ReactElement, ReactNode } from "react"
import { useEmptyTabStyles } from "./EmptyTab.styles.ts"

export interface EmptyTabProps {
  icon: ReactElement
  title: string
  children?: ReactNode
}

/** Stands in for the results of a check that has none. */
export function EmptyTab({ icon, title, children }: EmptyTabProps) {
  const classes = useEmptyTabStyles()

  return (
    <div className={classes.root}>
      <span aria-hidden className={classes.icon}>
        {icon}
      </span>
      <Subtitle2 as="h2" align="center" className={classes.title}>
        {title}
      </Subtitle2>
      {children && (
        <Body1 as="p" align="center" className={classes.text}>
          {children}
        </Body1>
      )}
    </div>
  )
}
