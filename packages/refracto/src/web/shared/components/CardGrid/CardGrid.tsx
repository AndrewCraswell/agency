import type { ReactNode } from "react"
import { useCardGridStyles } from "./CardGrid.styles.ts"

export interface CardGridProps {
  /** The narrowest and widest a card can get, in pixels. */
  minWidth?: number
  maxWidth?: number
  /** However wide the page is. */
  mostColumns?: number
  children: ReactNode
}

/** Fills each row with as many cards as fit. */
export function CardGrid({ minWidth = 260, maxWidth, mostColumns, children }: CardGridProps) {
  const classes = useCardGridStyles()
  // Half a column more than wanted leaves room for the gaps, and is still too wide for another card.
  const least = mostColumns ? `max(${minWidth}px, ${100 / (mostColumns + 0.5)}%)` : `${minWidth}px`

  return (
    <div
      className={classes.grid}
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(min(${least}, 100%), ${maxWidth ? `${maxWidth}px` : "1fr"}))`
      }}
    >
      {children}
    </div>
  )
}
