import type { ReactNode } from "react"
import { PageHeader, type PageHeaderProps } from "../PageHeader/PageHeader.tsx"
import { usePageStyles } from "./Page.styles.ts"

export interface PageProps extends PageHeaderProps {
  children: ReactNode
}

/** A page that scrolls as a whole, with its title at the top. */
export function Page({ children, ...header }: PageProps) {
  const classes = usePageStyles()

  return (
    <div className={classes.page}>
      <PageHeader {...header} />
      {children}
    </div>
  )
}
