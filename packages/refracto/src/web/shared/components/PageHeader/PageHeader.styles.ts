import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const usePageHeaderStyles = makeStyles({
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "32px",
    padding: "28px 32px 20px",
    flex: "none",
    [PHONE]: { gap: "12px", padding: "20px 16px 16px" }
  },
  words: { display: "grid", gap: "2px" },
  title: { margin: "0" },
  scope: { color: tokens.colorNeutralForeground2, minHeight: "20px" },
  actions: { display: "flex", alignItems: "center", gap: "8px", flex: "none", whiteSpace: "nowrap" }
})
