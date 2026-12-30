import { Body1, Caption1, tokens } from "@fluentui/react-components"
import type { ReactNode } from "react"

export interface QuietProps {
  children: ReactNode
  isSmall?: boolean
  className?: string
}

/** Text that supports what is next to it. */
export function Quiet({ children, isSmall = false, className }: QuietProps) {
  const Text = isSmall ? Caption1 : Body1

  // A card that people can click gives its text one color. Only an inline style wins over that.
  return (
    <Text className={className} style={{ color: tokens.colorNeutralForeground3 }}>
      {children}
    </Text>
  )
}
