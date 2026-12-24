import { makeStyles, tokens } from "@fluentui/react-components"

export const useRuleRowStyles = makeStyles({
  row: {
    display: "grid",
    gridTemplateColumns: "20px minmax(0, 1fr)",
    gap: "10px",
    padding: "12px 0",
    ":not(:first-child)": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  icon: { display: "flex" },
  words: { display: "grid", gap: "4px" },
  rule: { color: tokens.colorNeutralForeground3, overflowWrap: "anywhere" },
  facts: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 6px" }
})
