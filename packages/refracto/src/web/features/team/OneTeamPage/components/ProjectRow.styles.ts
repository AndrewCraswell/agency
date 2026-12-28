import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useProjectRowStyles = makeStyles({
  // Beside the picture, a phone has no room for the name and the choice in one line.
  facts: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flex: "1",
    minWidth: "0",
    [PHONE]: { flexDirection: "column", alignItems: "start", gap: "8px", padding: "8px 0" }
  },
  words: { display: "grid", flex: "1", minWidth: "0", [PHONE]: { flex: "none" } },
  place: { overflowWrap: "anywhere", [PHONE]: { display: "none" } },
  option: { display: "grid" }
})
