import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../../../../shared/surfaces.ts"

export const useStyleChangeRowStyles = makeStyles({
  row: {
    display: "grid",
    gridTemplateColumns: "20px 1fr",
    gap: "0 12px",
    padding: "10px 0",
    ":not(:last-child)": { borderBottom: `1px solid ${tokens.colorNeutralStroke3}` }
  },
  icon: { display: "flex", color: tokens.colorNeutralForeground3 },
  words: { display: "grid", gap: "2px" },
  property: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
  values: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px" },
  arrow: { color: tokens.colorNeutralForeground3 },
  value: { display: "flex", alignItems: "center", gap: "6px" },
  swatch: {
    width: "14px",
    height: "14px",
    borderRadius: "4px",
    boxShadow: `inset 0 0 0 1px ${fade(tokens.colorNeutralForeground1, 22)}`
  },
  text: { fontWeight: tokens.fontWeightSemibold, fontVariantNumeric: "tabular-nums" },
  oldText: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightRegular }
})
