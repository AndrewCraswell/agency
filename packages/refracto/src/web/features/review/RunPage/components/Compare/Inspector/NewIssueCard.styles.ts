import { makeStyles, tokens } from "@fluentui/react-components"

export const useNewIssueCardStyles = makeStyles({
  card: { gap: "8px", cursor: "pointer" },
  // The same outline as the current mode, instead of the gray that Fluent gives a selected card.
  active: {
    background: tokens.colorNeutralBackground1,
    outline: `2px solid ${tokens.colorCompoundBrandStroke}`,
    ":hover": { background: tokens.colorNeutralBackground1 },
    ":active": { background: tokens.colorNeutralBackground1 }
  },
  heading: { display: "flex", alignItems: "center", gap: "8px" },
  number: {
    display: "grid",
    placeItems: "center",
    width: "20px",
    height: "20px",
    flex: "none",
    borderRadius: "50%",
    color: "#fff"
  },
  facts: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
  rule: { color: tokens.colorNeutralForeground2, overflowWrap: "anywhere" },
  advice: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
  link: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    marginLeft: "auto",
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200
  }
})
