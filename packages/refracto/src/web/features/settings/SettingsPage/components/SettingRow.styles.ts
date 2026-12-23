import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useSettingRowStyles = makeStyles({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: "20px",
    padding: "18px 20px",
    borderRadius: tokens.borderRadiusXLarge,
    [PHONE]: { flexWrap: "wrap", gap: "12px" }
  },
  words: { display: "grid", flex: "1", [PHONE]: { flexBasis: "70%" } }
})
