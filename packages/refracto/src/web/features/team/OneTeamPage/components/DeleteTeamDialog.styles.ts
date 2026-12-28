import { makeStyles } from "@fluentui/react-components"

export const useDeleteTeamDialogStyles = makeStyles({
  surface: { width: "min(480px, calc(100vw - 32px))" },
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px" },
  delete: { whiteSpace: "nowrap" }
})
