import { makeStyles, tokens } from "@fluentui/react-components"

export const useDecidedSummaryStyles = makeStyles({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: "20px",
    padding: "14px 20px",
    borderRadius: tokens.borderRadiusXLarge,
    cursor: "pointer"
  },
  words: { display: "flex", alignItems: "center", gap: "10px", flex: "none", width: "148px" },
  pictures: { flex: "1 1 0", minWidth: "0" },
  button: { flex: "none" }
})
