import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useModesCardStyles = makeStyles({
  card: { gap: "0", padding: "18px 20px 8px", borderRadius: tokens.borderRadiusXLarge },
  heading: {
    display: "flex",
    alignItems: "center",
    gap: "20px",
    paddingBottom: "14px",
    [PHONE]: { flexWrap: "wrap", gap: "12px" }
  },
  words: { display: "grid", flex: "1", [PHONE]: { flexBasis: "70%" } },
  row: { height: "40px", ":last-child": { borderBottomStyle: "none" } }
})
