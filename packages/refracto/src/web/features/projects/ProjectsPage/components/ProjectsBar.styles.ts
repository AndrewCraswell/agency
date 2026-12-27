import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useProjectsBarStyles = makeStyles({
  bar: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    [PHONE]: { flexDirection: "column", alignItems: "start" }
  },
  // Its first tab starts where the page does.
  tabs: { marginLeft: "-10px" },
  tools: { display: "flex", gap: "12px", marginLeft: "auto", [PHONE]: { width: "100%" } },
  toolsFirst: { flex: "1", justifyContent: "space-between", marginLeft: "0" }
})
