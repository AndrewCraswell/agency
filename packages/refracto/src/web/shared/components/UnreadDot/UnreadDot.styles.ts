import { makeStyles, tokens } from "@fluentui/react-components"

export const useUnreadDotStyles = makeStyles({
  dot: { flex: "none", width: "8px", height: "8px", borderRadius: "50%", background: tokens.colorBrandBackground }
})
