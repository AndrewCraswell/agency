import { makeStyles } from "@fluentui/react-components"

export const useBoxToolsStyles = makeStyles({
  root: { display: "flex", alignItems: "center", gap: "2px", padding: "0 6px 6px" },
  tool: { width: "28px", minWidth: "28px", height: "28px", padding: "0" },
  end: { display: "flex", alignItems: "center", gap: "6px", marginLeft: "auto" }
})
