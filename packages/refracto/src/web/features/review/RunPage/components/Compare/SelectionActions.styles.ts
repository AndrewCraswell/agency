import { makeStyles } from "@fluentui/react-components"

export const useSelectionActionsStyles = makeStyles({
  root: { display: "grid", gap: "10px" },
  heading: { display: "flex", alignItems: "center", gap: "8px" },
  count: { flex: "1" },
  decisions: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" },
  decision: { minWidth: "0" }
})
