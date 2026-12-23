import { makeStyles, tokens } from "@fluentui/react-components"

export const useStoryCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge },
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "8px 8px 8px 16px"
  },
  tools: { display: "flex", alignItems: "center", gap: "4px" },
  icon: { display: "flex" }
})
