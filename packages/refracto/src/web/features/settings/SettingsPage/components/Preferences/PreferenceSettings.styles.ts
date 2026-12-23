import { makeStyles } from "@fluentui/react-components"
import { TIGHT } from "../../../../../shared/media.ts"

export const usePreferenceSettingsStyles = makeStyles({
  parts: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "14px" },
  views: {
    gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
    [TIGHT]: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }
  },
  themes: { gridTemplateColumns: "repeat(2, minmax(0, 300px))" },
  control: { width: "260px", minWidth: "0", maxWidth: "100%" }
})
