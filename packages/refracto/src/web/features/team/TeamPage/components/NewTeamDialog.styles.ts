import { makeStyles } from "@fluentui/react-components"

export const useNewTeamDialogStyles = makeStyles({
  surface: { width: "min(560px, calc(100vw - 32px))" },
  content: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px" },
  create: { whiteSpace: "nowrap" }
})
