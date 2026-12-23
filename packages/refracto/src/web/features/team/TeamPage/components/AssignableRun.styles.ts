import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useAssignableRunStyles = makeStyles({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: "20px",
    padding: "14px 20px",
    borderRadius: tokens.borderRadiusXLarge,
    cursor: "pointer",
    "@media (max-width: 760px)": { flexWrap: "wrap", gap: "12px" },
    [PHONE]: { gap: "8px", padding: "14px 16px" }
  },
  words: { display: "grid", flex: "1", minWidth: "0", [PHONE]: { flexBasis: "calc(100% - 110px)" } },
  age: { width: "90px", [PHONE]: { width: "auto" } },
  reviewer: { width: "190px", minWidth: "0", [PHONE]: { flex: "1", whiteSpace: "nowrap" } }
})
