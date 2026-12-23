import type { ReactNode } from "react"
import { useHeroGridStyles } from "./HeroGrid.styles.ts"

export interface HeroGridProps {
  children: ReactNode
  /** Smaller cards. They sit beside the big one, or below it when the window is narrow. */
  aside: ReactNode
}

export function HeroGrid({ children, aside }: HeroGridProps) {
  const classes = useHeroGridStyles()

  return (
    <div className={aside ? classes.grid : undefined}>
      {children}
      {aside && <div className={classes.aside}>{aside}</div>}
    </div>
  )
}
