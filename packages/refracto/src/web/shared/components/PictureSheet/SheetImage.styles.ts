import { makeStyles, tokens } from "@fluentui/react-components"

export const useSheetImageStyles = makeStyles({
  /**
   * Lies over the sheet until the picture is there. A sheet is usually white, so without it every picture would flash.
   * It hides the outlines too, because they mean nothing on an empty sheet.
   */
  cover: {
    position: "absolute",
    inset: "0",
    zIndex: 1,
    pointerEvents: "none",
    background: tokens.colorNeutralBackground5,
    transitionProperty: "opacity",
    transitionDuration: tokens.durationFast,
    transitionTimingFunction: tokens.curveEasyEase
  },
  gone: { opacity: 0 }
})
