import { mergeClasses } from "@fluentui/react-components"
import type { ReactNode, Ref } from "react"
import { useSidePanelStyles } from "./SidePanel.styles.ts"

export interface SidePanelProps {
  label: string
  children: ReactNode
  className?: string
  ref?: Ref<HTMLElement>
}

/** A slim column on the right that goes with what is beside it. */
export function SidePanel({ label, children, className, ref }: SidePanelProps) {
  const classes = useSidePanelStyles()

  return (
    <aside ref={ref} tabIndex={-1} aria-label={label} className={mergeClasses(classes.panel, className)}>
      {children}
    </aside>
  )
}
