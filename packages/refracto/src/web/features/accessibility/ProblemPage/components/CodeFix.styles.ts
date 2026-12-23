import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeFixStyles = makeStyles({
  card: { gap: "0", padding: "0", fontFamily: tokens.fontFamilyMonospace, fontSize: "13px", lineHeight: "20px" },
  line: {
    display: "grid",
    gridTemplateColumns: "14px minmax(0, 1fr)",
    gap: "8px",
    padding: "10px 12px",
    textDecorationLine: "none"
  },
  removed: { background: tokens.colorStatusDangerBackground1 },
  added: { background: tokens.colorStatusSuccessBackground1 },
  removedSign: { color: tokens.colorStatusDangerForeground1, fontWeight: tokens.fontWeightSemibold },
  addedSign: { color: tokens.colorStatusSuccessForeground1, fontWeight: tokens.fontWeightSemibold },
  code: { color: tokens.colorNeutralForeground1, overflowWrap: "anywhere" }
})
