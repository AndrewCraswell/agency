import { Body1, mergeClasses } from "@fluentui/react-components"
import { useStyleChangeRowStyles } from "./StyleChangeRow.styles.ts"

export interface StyleValueProps {
  value: string
  isOld?: boolean
}

export function StyleValue({ value, isOld = false }: StyleValueProps) {
  const classes = useStyleChangeRowStyles()

  return (
    <span className={classes.value}>
      {value.startsWith("#") && <span aria-hidden className={classes.swatch} style={{ background: value }} />}
      <Body1 className={mergeClasses(classes.text, isOld && classes.oldText)}>
        {value === "none" ? "None" : value}
      </Body1>
    </span>
  )
}
