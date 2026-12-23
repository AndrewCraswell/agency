import { Body1, Title2 } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { usePageHeaderStyles } from "./PageHeader.styles.ts"

export interface PageHeaderProps {
  title: string
  /** What the page covers. Its line stays free while that loads. Null is for a page that never says it. */
  scope?: string | null
  actions?: ReactNode
}

export function PageHeader({ title, scope, actions }: PageHeaderProps) {
  const classes = usePageHeaderStyles()

  return (
    <header data-part="page-header" className={classes.header}>
      <div className={classes.words}>
        <Title2 as="h1" className={classes.title}>
          {title}
        </Title2>
        {scope !== null && <Body1 className={classes.scope}>{scope}</Body1>}
      </div>
      <div className={classes.actions}>{actions}</div>
    </header>
  )
}
