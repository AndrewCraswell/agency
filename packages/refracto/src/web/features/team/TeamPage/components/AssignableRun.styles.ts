import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useAssignableRunStyles = makeStyles({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: "20px",
    padding: "14px 20px",
    borderRadius: tokens.borderRadiusXLarge,
    "@media (max-width: 760px)": { flexWrap: "wrap", gap: "12px" },
    [PHONE]: { gap: "8px", padding: "14px 16px" }
  },
  words: {
    display: "grid",
    flex: "1",
    minWidth: "0",
    overflowWrap: "anywhere",
    [PHONE]: { flexBasis: "calc(100% - 110px)" }
  },
  age: { width: "90px", [PHONE]: { width: "auto" } },
  reviewers: { display: "flex", width: "190px", [PHONE]: { flex: "1" } },
  // The link that covers the card would lie above it.
  above: { position: "relative", zIndex: "1", display: "flex", minWidth: "0" }
})
