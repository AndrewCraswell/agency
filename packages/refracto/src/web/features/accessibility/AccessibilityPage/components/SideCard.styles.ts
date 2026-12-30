import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

/** The two cards beside the first problem have the same shape. */
export const useSideCardStyles = makeStyles({
  card: {
    display: "grid",
    gridTemplateColumns: "minmax(150px, 190px) minmax(170px, 1fr)",
    gap: "0",
    minHeight: "126px",
    padding: "0",
    borderRadius: tokens.borderRadius2XLarge,
    [PHONE]: { gridTemplateColumns: "132px minmax(0, 1fr)" }
  },
  words: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: "0",
    padding: "16px 16px 14px 20px",
    overflowWrap: "anywhere",
    [PHONE]: { padding: "14px" }
  },
  title: { margin: "0", fontSize: "18px", lineHeight: "24px" },
  space: { flex: "1" }
})
