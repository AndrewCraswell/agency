import { makeStyles, tokens } from "@fluentui/react-components"

export const usePriceCalculationStyles = makeStyles({
  card: { border: `1px solid ${tokens.colorNeutralStroke1}`, borderRadius: tokens.borderRadiusLarge, minWidth: "0" },
  header: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "0 12px",
    width: "100%"
  },
  amount: { display: "inline-flex", alignItems: "baseline", gap: "6px" },
  panel: { margin: "0", padding: "0 16px 16px" },
  sum: { width: "60%", whiteSpace: "normal" },
  number: { textAlign: "end", whiteSpace: "nowrap" },
  numberHeader: { "& > div": { justifyContent: "flex-end", textAlign: "end" } },
  label: { display: "grid", padding: "8px 0" },
  provider: { height: "44px", verticalAlign: "bottom", paddingBottom: "6px" },
  sources: { display: "flex", flexWrap: "wrap", gap: "4px 20px", padding: "16px 8px 0" }
})
