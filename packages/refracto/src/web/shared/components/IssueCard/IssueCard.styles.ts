import { makeStyles, tokens } from "@fluentui/react-components"

export const useIssueCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  // The link that covers the card lies above the rings.
  closeup: { position: "relative", isolation: "isolate", overflow: "hidden" },
  picture: { position: "absolute" },
  footer: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "6px",
    padding: "14px 16px 16px",
    overflowWrap: "anywhere"
  },
  title: { color: tokens.colorNeutralForeground2 },
  facts: { display: "flex", alignItems: "start", justifyContent: "space-between", gap: "12px", textAlign: "end" }
})
