import type { ReactNode } from "react"
import { useFormActionsStyles } from "./FormActions.styles.ts"

export interface FormActionsProps {
  children: ReactNode
}

/** What to do with the form above. In a narrow window it stays in sight. */
export function FormActions({ children }: FormActionsProps) {
  const classes = useFormActionsStyles()

  return <div className={classes.actions}>{children}</div>
}
