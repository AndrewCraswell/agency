import type { ReactElement } from "react"
import { PLAIN_TINT } from "../../../../shared/surfaces.ts"
import { useSettingIconStyles } from "./SettingIcon.styles.ts"

export interface SettingIconProps {
  children: ReactElement
}

export function SettingIcon({ children }: SettingIconProps) {
  const classes = useSettingIconStyles()

  return (
    <span aria-hidden className={classes.icon} style={{ background: PLAIN_TINT }}>
      {children}
    </span>
  )
}
