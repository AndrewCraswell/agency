import { makeStyles } from "@fluentui/react-components"

export const useWorkflowFileStyles = makeStyles({
  terminal: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px", paddingTop: "16px" },
  terminalTitle: { margin: "0" }
})
