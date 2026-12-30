import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

const line = `1px solid ${tokens.colorNeutralStroke3}`

export const useComponentHistoryStyles = makeStyles({
  root: {
    display: "flex",
    flex: "1",
    minHeight: "0",
    "@media (max-width: 760px)": { flexDirection: "column", overflowY: "auto" }
  },
  versions: {
    width: "340px",
    flex: "none",
    padding: "16px",
    boxSizing: "border-box",
    borderRight: line,
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    "@media (max-width: 760px)": { width: "100%", borderRight: "0", borderBottom: line }
  },
  list: { display: "grid", gap: "8px" },
  version: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "10px",
    borderRadius: tokens.borderRadiusLarge,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  current: {
    background: tokens.colorBrandBackground2,
    ":hover": { background: tokens.colorBrandBackground2Hover }
  },
  words: { display: "grid", minWidth: "0", overflowWrap: "anywhere" },
  quiet: { color: tokens.colorNeutralForeground2 },
  compare: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    flex: "1",
    minWidth: "0",
    minHeight: "420px",
    padding: "14px 24px 20px",
    [PHONE]: { flex: "none", height: "520px", boxSizing: "border-box", padding: "14px 16px 20px" }
  },
  heading: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px" }
})
