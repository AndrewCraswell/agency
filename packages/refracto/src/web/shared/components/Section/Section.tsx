import { mergeClasses, Subtitle2 } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useSectionStyles } from "./Section.styles.ts"

export interface SectionProps {
  title: string
  label?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}

export function Section({ title, label = title, action, children, className }: SectionProps) {
  const classes = useSectionStyles()

  return (
    <section aria-label={label} className={mergeClasses(classes.section, className)}>
      <div className={classes.heading}>
        <Subtitle2 as="h2" className={classes.title}>
          {title}
        </Subtitle2>
        {action}
      </div>
      {children}
    </section>
  )
}
