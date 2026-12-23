import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useGlobalSearchStyles = makeStyles({
  search: { position: "relative", width: "min(480px, 100%)" },
  icon: {
    position: "absolute",
    left: "10px",
    top: "6px",
    zIndex: 1,
    color: tokens.colorNeutralForeground3,
    pointerEvents: "none"
  },
  box: { width: "100%", minWidth: "0", boxShadow: tokens.shadow2 },
  input: { paddingLeft: "30px", minWidth: "0" },
  shortcut: { width: "auto", height: "auto", display: "flex", alignItems: "center", fontSize: "12px" },
  shortcutText: { whiteSpace: "nowrap", color: tokens.colorNeutralForeground3, [PHONE]: { display: "none" } }
})
