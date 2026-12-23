import { makeStyles, tokens } from "@fluentui/react-components"

export const useIssueCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge, cursor: "pointer" },
  closeup: { position: "relative", overflow: "hidden" },
  picture: { position: "absolute" },
  footer: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "6px", padding: "14px 16px 16px" },
  title: {
    justifyContent: "start",
    minWidth: "0",
    maxWidth: "100%",
    height: "22px",
    minHeight: "22px",
    padding: "0",
    border: "0"
  },
  facts: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }
})
