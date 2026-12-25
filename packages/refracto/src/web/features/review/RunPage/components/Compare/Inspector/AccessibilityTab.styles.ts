import { makeStyles, tokens } from "@fluentui/react-components"

export const useAccessibilityTabStyles = makeStyles({
  ignored: { display: "flex", alignItems: "center", gap: "10px", padding: "12px" },
  icon: { flex: "none", color: tokens.colorNeutralForeground3 },
  end: { marginLeft: "auto" },
  known: { display: "grid", gap: "12px" },
  knownIssue: { display: "grid", gap: "2px" }
})
