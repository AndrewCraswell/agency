import { Body1Strong } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useChoiceCardStyles } from "./ChoiceCard.styles.ts"

export interface ChoiceLabelProps {
  icon: ReactNode
  title: string
  text: string
  /** What to compare the choices by. */
  end?: ReactNode
}

export function ChoiceLabel({ icon, title, text, end }: ChoiceLabelProps) {
  const classes = useChoiceCardStyles()

  return (
    <span className={classes.label}>
      {icon}
      <span className={classes.words}>
        <Body1Strong>{title}</Body1Strong>
        <Quiet>{text}</Quiet>
      </span>
      {end && <span className={classes.end}>{end}</span>}
    </span>
  )
}
