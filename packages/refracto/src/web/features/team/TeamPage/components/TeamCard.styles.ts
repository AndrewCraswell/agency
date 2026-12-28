import { makeStyles, tokens } from "@fluentui/react-components"

export const useTeamCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: {
    display: "flex",
    alignItems: "stretch",
    justifyContent: "space-between",
    gap: "12px",
    padding: "16px 20px"
  },
  words: { display: "grid", alignContent: "space-between", justifyItems: "start", gap: "6px", minWidth: "0" },
  title: { color: tokens.colorNeutralForeground2, lineHeight: "28px" },
  fact: { color: tokens.colorNeutralForeground2 },
  people: {
    display: "grid",
    flex: "none",
    justifyItems: "end",
    alignContent: "space-between",
    gap: "6px",
    // The avatars lie above the link that covers the card.
    pointerEvents: "none"
  }
})
