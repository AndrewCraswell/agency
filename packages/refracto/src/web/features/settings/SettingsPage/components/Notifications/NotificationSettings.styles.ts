import { makeStyles, tokens } from "@fluentui/react-components"

/** Below this, the email goes below the settings. */
const ONE_COLUMN = "@container (max-width: 640px)"

export const useNotificationSettingsStyles = makeStyles({
  columns: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.12fr)",
    alignItems: "start",
    gap: "32px",
    [ONE_COLUMN]: { gridTemplateColumns: "minmax(0, 1fr)" }
  },
  settings: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "32px" },
  loadingSettings: { display: "grid", alignContent: "start", gap: "18px" },
  loadingRow: { display: "flex", alignItems: "center", justifyContent: "space-between", height: "38px" },
  loadingTitle: { margin: "6px 0" },
  loadingSwitch: { width: "40px", height: "20px", borderRadius: "10px" },
  loadingEmail: { height: "520px", borderRadius: tokens.borderRadius3XLarge }
})
