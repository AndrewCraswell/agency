import { makeStyles } from "@fluentui/react-components"

export const useAccessibilityTabStyles = makeStyles({
  accepted: { display: "flex", alignItems: "center", gap: "10px", padding: "12px" },
  end: { marginLeft: "auto" },
  known: { display: "grid", gap: "12px" },
  knownIssue: { display: "grid", gap: "2px" }
})
