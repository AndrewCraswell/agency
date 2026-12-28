import { makeStyles, tokens } from "@fluentui/react-components"

export const useTeamCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge, cursor: "pointer" },
  footer: {
    display: "flex",
    alignItems: "stretch",
    justifyContent: "space-between",
    gap: "12px",
    padding: "16px 20px"
  },
  words: { display: "grid", alignContent: "space-between", justifyItems: "start", gap: "6px", minWidth: "0" },
  title: { justifyContent: "start", minWidth: "0", maxWidth: "100%", minHeight: "28px", padding: "0", border: "0" },
  people: { display: "grid", flex: "none", justifyItems: "end", alignContent: "space-between", gap: "6px" }
})
