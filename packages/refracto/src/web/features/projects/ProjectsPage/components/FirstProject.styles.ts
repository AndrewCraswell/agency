import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { BEAM } from "../../../../shared/surfaces.ts"

export const useFirstProjectStyles = makeStyles({
  provider: { background: "transparent", minWidth: "0" },
  card: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 5fr) minmax(0, 6fr)",
    alignItems: "center",
    minHeight: "440px",
    background: BEAM,
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: "0 12px 32px rgba(15, 60, 130, .28)",
    overflow: "hidden",
    [PHONE]: { gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "auto 250px" }
  },
  words: {
    display: "grid",
    justifyItems: "start",
    gap: "16px",
    padding: "40px 0 40px 56px",
    [PHONE]: { padding: "28px 24px" }
  },
  title: { margin: "0", textWrap: "balance" },
  // Cut off at the edge, so that no picture ever lies over the words.
  pictures: { alignSelf: "stretch", overflow: "hidden" },
  sheet: { boxShadow: "0 14px 34px rgba(0, 12, 50, .38)" }
})
