import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useSettingsTabsStyles = makeStyles({
  tabs: { flex: "none", padding: "0 22px 8px", [PHONE]: { padding: "0 10px 8px" } }
})
