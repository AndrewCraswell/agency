import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useWaitingRunStyles = makeStyles({
  card: {
    display: "grid",
    gridTemplateColumns: "minmax(120px, 168px) minmax(min(256px, 60%), 1fr)",
    gap: "0",
    height: "126px",
    padding: "0",
    borderRadius: tokens.borderRadius2XLarge,
    cursor: "pointer",
    [PHONE]: { gridTemplateColumns: "104px minmax(0, 1fr)" }
  },
  pictures: { position: "relative", overflow: "hidden", height: "100%" },
  place: { position: "absolute" },
  sheet: { boxShadow: tokens.shadow8 },
  words: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: "0",
    padding: "14px 16px 14px 20px",
    [PHONE]: { padding: "14px" }
  },
  title: { display: "block", margin: "0", fontSize: "18px", lineHeight: "24px" },
  space: { flex: "1" },
  end: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }
})
