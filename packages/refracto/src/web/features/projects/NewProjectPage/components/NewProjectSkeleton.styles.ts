import { makeStyles, tokens } from "@fluentui/react-components"

export const useNewProjectSkeletonStyles = makeStyles({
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
