import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../shared/media.ts"

export const useGlobalSearchStyles = makeStyles({
  search: { position: "relative", width: "100%" },
  box: { width: "100%", minWidth: "0", boxShadow: tokens.shadow2 },
  before: { display: "flex", alignItems: "center", gap: "8px", paddingRight: "2px" },
  shortcut: { color: tokens.colorNeutralForeground3, [PHONE]: { display: "none" } },
  panel: {
    display: "flex",
    flexDirection: "column",
    boxSizing: "border-box",
    maxHeight: "min(560px, calc(100vh - 72px))",
    padding: "0",
    overflow: "hidden"
  }
})
