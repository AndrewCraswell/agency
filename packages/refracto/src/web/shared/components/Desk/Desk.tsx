import { mergeClasses, tokens } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { tintOf } from "../../surfaces.ts"
import { useDeskStyles } from "./Desk.styles.ts"

export interface DeskProps {
  /** The kind of component on it, which gives the desk its color. */
  kind: string
  height: number
  /** There is no picture on it yet. */
  isWaiting?: boolean
  children: ReactNode
  className?: string
}

/** The colored surface that a picture lies on. */
export function Desk({ kind, height, isWaiting = false, children, className }: DeskProps) {
  const classes = useDeskStyles()

  return (
    <div
      className={mergeClasses(classes.desk, className)}
      style={{ height, background: isWaiting ? tokens.colorNeutralBackground3 : tintOf(kind) }}
    >
      {children}
    </div>
  )
}
