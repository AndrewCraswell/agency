import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useSettingRowStyles = makeStyles({
  row: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "24px",
    minHeight: "64px",
    padding: "10px 0",
    boxSizing: "border-box",
    [PHONE]: { flexWrap: "wrap", gap: "8px 16px" }
  },
  // On a phone, a wide control goes below the words, and a switch stays beside them.
  words: { display: "grid", minWidth: "0", [PHONE]: { flex: "1 1 160px" } },
  title: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 10px", minWidth: "0" },
  name: { overflowWrap: "anywhere" },
  control: { display: "flex", alignItems: "center", flex: "none", gap: "12px", maxWidth: "100%" }
})
