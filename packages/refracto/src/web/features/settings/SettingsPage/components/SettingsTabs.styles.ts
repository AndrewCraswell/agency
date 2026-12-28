import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useSettingsTabsStyles = makeStyles({
  // Not every page fits on a phone, so the tabs scroll sideways there.
  tabs: {
    flex: "none",
    padding: "0 22px 8px",
    overflowX: "auto",
    scrollbarWidth: "none",
    [PHONE]: { padding: "0 10px 8px" }
  },
  tab: { flex: "none" }
})
