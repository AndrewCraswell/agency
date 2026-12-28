import { makeStyles } from "@fluentui/react-components"
import { STACKED } from "../FirstRunPage.styles.ts"

export const useLostTouchStyles = makeStyles({
  // Ends where the pictures end.
  root: { flex: "none", padding: "20px 52px 0 40px", [STACKED]: { padding: "20px clamp(16px, 4vw, 40px) 0" } }
})
