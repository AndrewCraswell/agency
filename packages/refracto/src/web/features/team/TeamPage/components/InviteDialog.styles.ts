import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useInviteDialogStyles = makeStyles({
  surface: { width: "min(560px, calc(100vw - 32px))" },
  content: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    alignItems: "start",
    gap: "16px",
    [PHONE]: { gridTemplateColumns: "minmax(0, 1fr)" }
  },
  whole: { gridColumn: "1 / -1" },
  loading: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "16px",
    [PHONE]: { gridTemplateColumns: "minmax(0, 1fr)" }
  },
  loadingField: { display: "grid", gap: "6px" },
  choice: { minWidth: "0" },
  send: { whiteSpace: "nowrap" }
})
