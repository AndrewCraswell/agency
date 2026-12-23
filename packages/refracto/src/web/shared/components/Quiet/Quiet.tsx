import { Body1, Caption1, mergeClasses, tokens } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useQuietStyles } from "./Quiet.styles.ts"

export interface QuietProps {
  children: ReactNode
  isSmall?: boolean
  /** Cut it off with an ellipsis instead of wrapping. */
  isTruncated?: boolean
  className?: string
}

/** Text that supports what is next to it. */
export function Quiet({ children, isSmall = false, isTruncated = false, className }: QuietProps) {
  const classes = useQuietStyles()
  const Text = isSmall ? Caption1 : Body1

  // A card that people can click gives its text one color. Only an inline style wins over that.
  return (
    <Text
      className={mergeClasses(isTruncated && classes.truncated, className)}
      style={{ color: tokens.colorNeutralForeground3 }}
    >
      {children}
    </Text>
  )
}
