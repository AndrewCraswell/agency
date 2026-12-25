import { makeStyles, tokens } from "@fluentui/react-components"
import { TIGHT } from "../../media.ts"

const line = `1px solid ${tokens.colorNeutralStroke3}`

export const useCompareLayoutStyles = makeStyles({
  root: { display: "flex", flex: "1", minHeight: "0", position: "relative" },
  body: { display: "flex", flex: "1", minWidth: "0", minHeight: "0" },
  smallBody: { flex: "1", minHeight: "0", overflowY: "auto" },
  list: { display: "flex", width: "268px", flex: "none", minHeight: "0", borderRight: line },
  smallList: { borderTop: line },
  center: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    flex: "1",
    minWidth: "0",
    padding: "14px 20px 20px",
    containerType: "inline-size"
  },
  smallCenter: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    height: "100%",
    minHeight: "480px",
    padding: "12px",
    boxSizing: "border-box",
    containerType: "inline-size"
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minHeight: "38px",
    [TIGHT]: { flexWrap: "wrap", justifyContent: "space-between" }
  },
  // Where it is tight, the name shares its row with the two buttons, and the choices get a row of their own.
  title: { display: "block", margin: "0", minWidth: "0", [TIGHT]: { flex: "1 1 calc(100% - 96px)" } },
  loadingTitle: { width: "160px" },
  secondRow: { display: "contents", [TIGHT]: { display: "flex", order: 1 } },
  subtitle: { color: tokens.colorNeutralForeground2, fontWeight: tokens.fontWeightRegular },
  space: { flex: "1", [TIGHT]: { display: "none" } },
  details: {
    width: "336px",
    flex: "none",
    borderLeft: line,
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`
  },
  smallDetails: { borderTop: line }
})
