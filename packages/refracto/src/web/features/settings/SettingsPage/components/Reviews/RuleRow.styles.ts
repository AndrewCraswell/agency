import { makeStyles, tokens } from "@fluentui/react-components"

export const useRuleRowStyles = makeStyles({
  row: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    minHeight: "68px",
    padding: "10px 0",
    "& + &": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  // On a narrow screen, the people go below the name.
  details: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 14px", flex: "1", minWidth: "0" },
  words: { display: "grid", flex: "1 1 120px", minWidth: "0", overflowWrap: "anywhere" }
})
