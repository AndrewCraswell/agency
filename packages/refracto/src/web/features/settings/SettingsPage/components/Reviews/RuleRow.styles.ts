import { makeStyles, tokens } from "@fluentui/react-components"

export const useRuleRowStyles = makeStyles({
  row: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    minHeight: "68px",
    "& + &": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` }
  },
  words: { display: "grid", flex: "1", minWidth: "0" }
})
