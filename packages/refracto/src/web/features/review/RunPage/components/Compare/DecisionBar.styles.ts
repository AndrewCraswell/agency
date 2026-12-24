import { makeStyles } from "@fluentui/react-components"

export const useDecisionBarStyles = makeStyles({
  decision: { display: "flex", alignItems: "center", gap: "8px", padding: "0 8px", whiteSpace: "nowrap" },
  /** Makes the icon as large as the button to reject, which was here before the decision. */
  result: { margin: "6px" },
  action: { minWidth: "0", whiteSpace: "nowrap" },
  approve: { minWidth: "104px" },
  roomyApprove: { minWidth: "120px" }
})
