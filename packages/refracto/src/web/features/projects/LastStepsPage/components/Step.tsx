import { Body1Strong, Card, mergeClasses } from "@fluentui/react-components"
import { CheckmarkCircle24Filled } from "@fluentui/react-icons"
import type { ReactElement, ReactNode } from "react"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useStepStyles } from "./Step.styles.ts"

export interface StepProps {
  isDone: boolean
  /** Shown until it is done. */
  icon: ReactElement
  title: string
  text: ReactNode
  action?: ReactElement
}

export function Step({ isDone, icon, title, text, action }: StepProps) {
  const classes = useStepStyles()

  return (
    <li>
      <Card orientation="horizontal" className={classes.card}>
        <span className={mergeClasses(classes.tile, isDone && classes.doneTile)}>
          {isDone ? <CheckmarkCircle24Filled aria-label="Done" /> : icon}
        </span>
        <span className={classes.words}>
          <Body1Strong>{title}</Body1Strong>
          {text && <Quiet>{text}</Quiet>}
        </span>
        {action && <span className={classes.action}>{action}</span>}
      </Card>
    </li>
  )
}
