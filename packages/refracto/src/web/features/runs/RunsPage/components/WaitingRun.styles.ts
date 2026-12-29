import { makeStyles, tokens } from "@fluentui/react-components"
import { clampLines } from "../../../../shared/clampLines.ts"
import { PHONE } from "../../../../shared/media.ts"

export const useWaitingRunStyles = makeStyles({
  card: {
    display: "grid",
    gridTemplateColumns: "minmax(96px, 26%) minmax(0, 1fr)",
    gap: "0",
    minHeight: "126px",
    padding: "0",
    borderRadius: tokens.borderRadius2XLarge,
    [PHONE]: { gridTemplateColumns: "104px minmax(0, 1fr)" }
  },
  pictures: { overflow: "hidden", height: "100%" },
  sheet: { boxShadow: tokens.shadow8 },
  words: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: "0",
    padding: "14px 16px 14px 20px",
    [PHONE]: { padding: "14px" }
  },
  title: { margin: "0", fontSize: "16px", lineHeight: "22px", overflowWrap: "anywhere", ...clampLines(4) },
  space: { flex: "1" },
  end: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }
})
