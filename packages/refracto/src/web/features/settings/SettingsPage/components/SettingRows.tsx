import { Card } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useSettingRowsStyles } from "./SettingRows.styles.ts"

export interface SettingRowsProps {
  children: ReactNode
}

/** Settings that belong together, with a line only between them. */
export function SettingRows({ children }: SettingRowsProps) {
  const classes = useSettingRowsStyles()

  return (
    <Card className={classes.card}>
      <div className={classes.rows}>{children}</div>
    </Card>
  )
}
