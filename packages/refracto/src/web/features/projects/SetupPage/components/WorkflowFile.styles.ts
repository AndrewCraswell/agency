import { makeStyles } from "@fluentui/react-components"

export const useWorkflowFileStyles = makeStyles({
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" },
  terminal: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px", paddingTop: "16px" },
  terminalTitle: { margin: "0" }
})
