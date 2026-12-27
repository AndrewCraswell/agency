import { Body1, Body1Strong, mergeClasses, Subtitle1 } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { usePlaceholderStyles } from "./Placeholder.styles.ts"

export interface PlaceholderProps {
  title: string
  children?: ReactNode
  icon?: ReactNode
  /** Pictures above the title, instead of an icon. */
  picture?: ReactNode
  actions?: ReactNode
  /** For something that went wrong, instead of something that is empty. */
  isFailure?: boolean
  /** For part of a page. */
  isSmall?: boolean
  /** For a page that has no other title. */
  isPageTitle?: boolean
}

/** Stands in for something that is empty, missing, or broken, and says what to do next. */
export function Placeholder(props: PlaceholderProps) {
  const { title, children, icon, picture, actions, isFailure = false, isSmall = false, isPageTitle = false } = props
  const classes = usePlaceholderStyles()

  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An `output` can't contain headings.
      role="status"
      data-part="state"
      className={mergeClasses(classes.root, isSmall && classes.small)}
    >
      {picture}
      {icon && (
        <span className={mergeClasses(classes.icon, isSmall && classes.smallIcon, isFailure && classes.failedIcon)}>
          {icon}
        </span>
      )}
      <div className={classes.words}>
        {isSmall ? (
          <Body1Strong as="h2" align="center" className={classes.title}>
            {title}
          </Body1Strong>
        ) : (
          <Subtitle1 as={isPageTitle ? "h1" : "h2"} align="center" className={classes.title}>
            {title}
          </Subtitle1>
        )}
        {children && (
          <Body1 align="center" className={classes.text}>
            {children}
          </Body1>
        )}
      </div>
      {actions && <div className={classes.actions}>{actions}</div>}
    </div>
  )
}
