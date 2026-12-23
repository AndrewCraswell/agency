import { Body1Strong, Card } from "@fluentui/react-components"
import type { ReactElement, ReactNode } from "react"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { SettingIcon } from "./SettingIcon.tsx"
import { useSettingRowStyles } from "./SettingRow.styles.ts"

export interface SettingRowProps {
  icon: ReactElement
  title: string
  description: string
  /** What changes it. */
  children: ReactNode
}

export function SettingRow({ icon, title, description, children }: SettingRowProps) {
  const classes = useSettingRowStyles()

  return (
    <Card className={classes.card}>
      <SettingIcon>{icon}</SettingIcon>
      <span className={classes.words}>
        <Body1Strong>{title}</Body1Strong>
        <Quiet>{description}</Quiet>
      </span>
      {children}
    </Card>
  )
}
