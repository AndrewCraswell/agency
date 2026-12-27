import { Subtitle2 } from "@fluentui/react-components"
import { Logo } from "../../../shared/components/Logo/Logo.tsx"
import { useBrandStyles } from "./Brand.styles.ts"

/** Stands at the top of every page that has no menu yet. */
export function Brand() {
  const classes = useBrandStyles()

  return (
    <div className={classes.root}>
      <Logo size={28} />
      <Subtitle2>Refracto</Subtitle2>
    </div>
  )
}
