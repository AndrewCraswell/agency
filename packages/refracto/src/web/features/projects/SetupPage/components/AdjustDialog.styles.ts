import { makeStyles } from "@fluentui/react-components"

export const useAdjustDialogStyles = makeStyles({
  surface: { width: "min(560px, calc(100vw - 32px))" },
  fields: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
    gap: "16px",
    alignItems: "start"
  },
  field: { minWidth: "0" },
  dropdown: { minWidth: "0" }
})
