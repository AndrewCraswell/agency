import { makeStyles, tokens } from "@fluentui/react-components"
import { CHANGE_COLOR } from "../../../surfaces.ts"
import { GOOD_COLOR } from "../../Rings/Rings.styles.ts"

export const useChangedAreasStyles = makeStyles({
  window: { position: "absolute", top: "-44px", right: "-44px", bottom: "-44px", pointerEvents: "none" },
  cut: { overflow: "hidden" },
  sheet: { position: "absolute" },
  area: {
    position: "absolute",
    border: `2px solid ${CHANGE_COLOR}`,
    borderRadius: tokens.borderRadiusMedium,
    boxSizing: "border-box",
    pointerEvents: "auto",
    "& .ignore-area": {
      opacity: 0,
      transitionProperty: "opacity",
      transitionDuration: tokens.durationFast
    },
    ":hover .ignore-area": { opacity: 1 },
    ":focus-within .ignore-area": { opacity: 1 }
  },
  fixed: { border: `2px solid ${GOOD_COLOR}` },
  ignore: {
    position: "absolute",
    bottom: "100%",
    whiteSpace: "nowrap",
    boxShadow: tokens.shadow8,
    zIndex: 3
  },
  ignoreLeft: { left: "-2px" },
  ignoreRight: { right: "-2px" }
})
