import type { ReactNode } from "react"
import { useChoiceCardStyles } from "./ChoiceCard.styles.ts"

export interface ChoiceIconProps {
  /** An icon of 24 pixels. */
  children: ReactNode
}

/** The colored tile of a choice that has no logo or picture. */
export function ChoiceIcon({ children }: ChoiceIconProps) {
  const classes = useChoiceCardStyles()

  return <span className={classes.icon}>{children}</span>
}
