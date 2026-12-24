import { makeStyles } from "@fluentui/react-components"

export const useDecisionBarStyles = makeStyles({
  decision: { display: "flex", alignItems: "center", gap: "8px", padding: "0 8px", whiteSpace: "nowrap" },
  action: { minWidth: "0", whiteSpace: "nowrap" },
  approve: { minWidth: "104px" },
  roomyApprove: { minWidth: "120px" }
})
