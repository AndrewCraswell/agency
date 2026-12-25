import { makeStyles, tokens } from "@fluentui/react-components"
import { CHANGE_COLOR } from "../../../surfaces.ts"
import { GOOD_COLOR } from "../../Rings/Rings.styles.ts"

export const useChangedAreasStyles = makeStyles({
  window: { position: "absolute", top: "-8px", right: "-8px", bottom: "-8px", pointerEvents: "none" },
  cut: { overflow: "hidden" },
  sheet: { position: "absolute" },
  area: {
    position: "absolute",
    border: `2px solid ${CHANGE_COLOR}`,
    borderRadius: tokens.borderRadiusMedium,
    boxSizing: "border-box"
  },
  fixed: { border: `2px solid ${GOOD_COLOR}` }
})
