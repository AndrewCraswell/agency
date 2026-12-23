import { mergeClasses, Subtitle2 } from "@fluentui/react-components"
import { useId, type ReactNode } from "react"
import { useSectionStyles } from "./Section.styles.ts"

export interface SectionProps {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
}

export function Section({ title, action, children, className }: SectionProps) {
  const classes = useSectionStyles()
  const id = useId()

  return (
    <section aria-labelledby={id} className={mergeClasses(classes.section, className)}>
      <div className={classes.heading}>
        <Subtitle2 as="h2" id={id} className={classes.title}>
          {title}
        </Subtitle2>
        {action}
      </div>
      {children}
    </section>
  )
}
