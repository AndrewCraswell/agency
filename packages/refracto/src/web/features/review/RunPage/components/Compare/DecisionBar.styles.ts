import { makeStyles } from "@fluentui/react-components"

export const useDecisionBarStyles = makeStyles({
  decision: { display: "flex", alignItems: "center", gap: "8px", padding: "0 8px", whiteSpace: "nowrap" },
  /** Makes the icon as large as the button to reject, which was here before the decision. */
  result: { margin: "6px" },
  action: { minWidth: "0", whiteSpace: "nowrap" },
  /** Fits the word in the wider fonts of Linux too, so that the bar keeps its width when "Undo" takes this place. */
  approve: { minWidth: "112px" },
  roomyApprove: { minWidth: "120px" }
})
