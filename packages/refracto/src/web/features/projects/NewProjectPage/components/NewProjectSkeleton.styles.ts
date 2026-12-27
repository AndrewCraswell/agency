import { makeStyles, tokens } from "@fluentui/react-components"

export const useNewProjectSkeletonStyles = makeStyles({
  rows: { display: "grid", gap: "4px" },
  row: { display: "flex", alignItems: "center", gap: "12px", height: "44px", padding: "0 12px" },
  rowName: { flex: "1" },
  rowAge: { width: "64px" },
  cards: { display: "grid", gap: "8px" },
  card: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    height: "70px",
    padding: "0 16px",
    boxSizing: "border-box",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge
  },
  cardWords: { display: "grid", gap: "8px", flex: "1" }
})
