import { Divider } from "@fluentui/react-components"
import { useFloatingBarStyles } from "./FloatingBar.styles.ts"

/** Separates tools from decisions in a floating bar. */
export function BarDivider() {
  const classes = useFloatingBarStyles()

  return <Divider vertical className={classes.divider} />
}
