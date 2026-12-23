import { Card } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useFloatingBarStyles } from "./FloatingBar.styles.ts"

export interface FloatingBarProps {
  label: string
  /** How far it floats above the bottom edge, in pixels. */
  bottom?: number
  children: ReactNode
}

/** Decisions float over what they are about, in the same bar on every page. */
export function FloatingBar({ label, bottom = 16, children }: FloatingBarProps) {
  const classes = useFloatingBarStyles()

  return (
    <Card
      size="small"
      data-part="review-bar"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Fluent's Card always renders a `div`.
      role="region"
      aria-label={label}
      className={classes.bar}
      style={{ bottom }}
    >
      {children}
    </Card>
  )
}
