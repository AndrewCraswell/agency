import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../../shared/media.ts"

export const useDecisionRowStyles = makeStyles({
  row: { display: "flex", alignItems: "center", gap: "12px" },
  words: { display: "grid", flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  pictures: { flex: "none", [PHONE]: { display: "none" } }
})
