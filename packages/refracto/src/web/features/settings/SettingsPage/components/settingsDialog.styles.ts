import { makeStyles } from "@fluentui/react-components"

export const useSettingsDialogStyles = makeStyles({
  surface: { width: "min(480px, calc(100vw - 32px))" },
  fields: { display: "grid", gap: "16px" },
  confirm: { whiteSpace: "nowrap" }
})
