import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    // Below names of different lengths, the badges and the facts of a row of cards still line up.
    gridTemplateRows: "1fr",
    flex: "1",
    gap: "8px",
    padding: "14px 16px 16px"
  },
  line: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" },
  title: { color: tokens.colorNeutralForeground2, lineHeight: "24px", overflowWrap: "anywhere" },
  badge: { display: "flex" },
  fact: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    color: tokens.colorNeutralForeground2,
    whiteSpace: "nowrap"
  }
})
