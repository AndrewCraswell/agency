import { Body1Strong } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useSettingRowStyles } from "./SettingRow.styles.ts"

export interface SettingRowProps {
  title: string
  /** Only what the title and the control don't say already. */
  note?: string
  /** The control that changes it. */
  children: ReactNode
}

export function SettingRow({ title, note, children }: SettingRowProps) {
  const classes = useSettingRowStyles()

  return (
    <div className={classes.row}>
      <span className={classes.words}>
        <Body1Strong>{title}</Body1Strong>
        {note && <Quiet>{note}</Quiet>}
      </span>
      <span className={classes.control}>{children}</span>
    </div>
  )
}
