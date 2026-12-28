import { Body1Strong } from "@fluentui/react-components"
import type { ReactElement, ReactNode } from "react"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useSettingRowStyles } from "./SettingRow.styles.ts"

export interface SettingRowProps {
  title: string
  /** Says how it stands. */
  badge?: ReactElement
  /** Only what the title and the control don't say already. */
  note?: string
  /** What applies until the new value does. */
  current?: string
  /** The control that changes it. */
  children: ReactNode
}

export function SettingRow({ title, badge, note, current, children }: SettingRowProps) {
  const classes = useSettingRowStyles()

  return (
    <div className={classes.row}>
      <span className={classes.words}>
        <span className={classes.title}>
          <Body1Strong className={classes.name}>{title}</Body1Strong>
          {badge}
        </span>
        {note && <Quiet>{note}</Quiet>}
      </span>
      <span className={classes.control}>
        {current && <Quiet>Now {current}</Quiet>}
        {children}
      </span>
    </div>
  )
}
