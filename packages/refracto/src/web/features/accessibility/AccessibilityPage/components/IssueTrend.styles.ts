import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../../shared/surfaces.ts"

export const useIssueTrendStyles = makeStyles({
  chart: {
    display: "grid",
    gridTemplateRows: "1fr auto",
    gap: "4px",
    padding: "14px 16px 8px",
    boxSizing: "border-box"
  },
  columns: { display: "flex", alignItems: "end", gap: "4px" },
  // As narrow as in a full chart of eight weeks, however few weeks there are.
  column: { display: "flex", alignItems: "end", flex: "1", maxWidth: "calc((100% - 28px) / 8)", height: "100%" },
  bar: {
    width: "100%",
    borderRadius: "4px 4px 0 0",
    background: fade(tokens.colorCompoundBrandBackground, 38)
  },
  lastBar: { background: tokens.colorCompoundBrandBackground },
  axis: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    color: tokens.colorNeutralForeground2
  }
})
