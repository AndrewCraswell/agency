import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { BEAM } from "../../../../shared/surfaces.ts"

const PICTURE_SHADOW = "0 14px 34px rgba(0, 12, 50, .38)"

export const useFirstProblemStyles = makeStyles({
  provider: { background: "transparent", minWidth: "0" },
  card: {
    display: "grid",
    position: "relative",
    isolation: "isolate",
    minHeight: "268px",
    padding: "0",
    background: BEAM,
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: "0 12px 32px rgba(15, 60, 130, .28)",
    ":hover": { background: BEAM },
    ":active": { background: BEAM },
    [PHONE]: { minHeight: "0" }
  },
  words: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    width: "min(40%, 300px)",
    padding: "28px 0 28px 32px",
    boxSizing: "border-box",
    [PHONE]: { width: "100%", padding: "208px 20px 20px" }
  },
  title: { margin: "0", textWrap: "balance", overflowWrap: "anywhere" },
  text: { textWrap: "pretty", overflowWrap: "anywhere" },
  space: { flex: "1" },
  // Below the words, which can't have a position, because the link in them covers the whole card.
  pictures: {
    position: "absolute",
    zIndex: "-1",
    inset: "0",
    overflow: "hidden",
    borderRadius: "inherit",
    // Above the words instead of beside them, smaller, with the clearest picture in the middle.
    [PHONE]: {
      right: "auto",
      bottom: "auto",
      left: "-33%",
      width: "185%",
      height: "300px",
      transform: "scale(.65)",
      transformOrigin: "0 0"
    }
  },
  place: { position: "absolute" },
  sheet: { boxShadow: PICTURE_SHADOW },
  colors: { position: "absolute", right: "22px", bottom: "16px", zIndex: 6, background: "transparent" },
  colorCard: {
    flexDirection: "row",
    gap: "0",
    padding: "0",
    borderRadius: tokens.borderRadiusXLarge,
    boxShadow: PICTURE_SHADOW
  },
  divider: { flex: "none", alignSelf: "center", height: "36px" }
})
