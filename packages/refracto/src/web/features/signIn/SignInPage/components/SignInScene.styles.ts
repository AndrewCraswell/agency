import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { BEAM } from "../../../../shared/surfaces.ts"
import { NARROW } from "../layout.ts"

export const useSignInSceneStyles = makeStyles({
  frame: {
    display: "grid",
    placeItems: "center",
    flex: "1",
    minWidth: "0",
    margin: "28px 28px 28px 0",
    position: "relative",
    background: BEAM,
    borderRadius: "24px",
    boxShadow: tokens.shadow28,
    overflow: "hidden",
    isolation: "isolate",
    [NARROW]: { flex: "none", height: "380px", margin: "40px clamp(24px, 12vw, 120px)" },
    [PHONE]: { height: "340px", margin: "32px 24px 24px" }
  },
  pictures: { position: "absolute", inset: "0", zIndex: -1 },
  sheet: { boxShadow: "0 14px 34px rgba(0, 12, 50, .38)" },
  /** The pictures step back, so that the one in front of them says what happens. */
  faded: { opacity: 0.38 },
  provider: {
    display: "grid",
    justifyItems: "center",
    width: "100%",
    padding: "24px",
    boxSizing: "border-box",
    background: "transparent"
  }
})
