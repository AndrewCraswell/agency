import { makeStyles, tokens } from "@fluentui/react-components"

export const useReactionsStyles = makeStyles({
  root: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px" },
  emoji: { fontSize: "15px", lineHeight: "20px" },
  count: { fontVariantNumeric: "tabular-nums" },
  mine: { fontWeight: tokens.fontWeightSemibold },
  more: { minWidth: "0", padding: "0 6px", color: tokens.colorNeutralForeground3 }
})
