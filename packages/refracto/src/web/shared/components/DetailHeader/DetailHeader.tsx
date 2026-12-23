import { Divider, mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { BackButton, type BackButtonProps } from "../BackButton/BackButton.tsx"
import { useDetailHeaderStyles } from "./DetailHeader.styles.ts"

export interface DetailHeaderProps {
  back: { to: BackButtonProps["to"]; label: string }
  picture?: ReactNode
  /** The page's name, and whatever belongs on the same line. */
  title: ReactNode
  /** The line below the name. */
  facts: ReactNode
  actions?: ReactNode
  /** The page has tabs right below, which draw the line instead. */
  hasTabsBelow?: boolean
}

/** The top of a page about one thing: the way back, its name, and how much it covers. */
export function DetailHeader({ back, picture, title, facts, actions, hasTabsBelow = false }: DetailHeaderProps) {
  const classes = useDetailHeaderStyles()

  return (
    <header data-part="detail-header" className={mergeClasses(classes.header, !hasTabsBelow && classes.line)}>
      <BackButton to={back.to}>{back.label}</BackButton>
      <Divider vertical className={classes.divider} />
      {picture}
      <div className={classes.words}>
        {title}
        {facts}
      </div>
      {actions}
    </header>
  )
}
