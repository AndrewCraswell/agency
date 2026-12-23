import { makeStyles, tokens } from "@fluentui/react-components"

export const useRunResultStyles = makeStyles({
  root: { display: "grid", gap: "6px", width: "100%", maxWidth: "150px" },
  bar: { display: "flex", gap: "2px", height: "6px" },
  part: { flexBasis: "0", borderRadius: "3px" },
  approved: { background: tokens.colorStatusSuccessBackground3 },
  rejected: { background: tokens.colorStatusDangerBackground3 },
  open: { background: tokens.colorNeutralBackground6 }
})
