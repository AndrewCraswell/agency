import { makeStyles, tokens } from "@fluentui/react-components"

export const useTeamCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    // Below names of different lengths, the people and the facts of a row of cards still line up.
    gridTemplateRows: "1fr",
    flex: "1",
    gap: "8px",
    padding: "16px 20px"
  },
  title: { color: tokens.colorNeutralForeground2, lineHeight: "24px", overflowWrap: "anywhere" },
  // A team without people keeps the space. The avatars lie above the link that covers the card.
  people: { display: "flex", minHeight: "28px", pointerEvents: "none" },
  facts: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    color: tokens.colorNeutralForeground2
  }
})
