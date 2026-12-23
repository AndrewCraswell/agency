import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useSettingsPageStyles = makeStyles({
  content: {
    maxWidth: "820px",
    padding: "0 32px 48px",
    [PHONE]: { padding: "0 16px 32px" }
  },
  tabs: { margin: "0 0 16px -10px" },
  rows: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "8px" }
})
