import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../surfaces.ts"

const background = [
  `linear-gradient(120deg, ${fade(tokens.colorPaletteBlueBackground2, 50)}`,
  `${fade(tokens.colorPaletteLavenderBackground2, 50)} 60%`,
  `${fade(tokens.colorPaletteMagentaBackground2, 40)})`,
  tokens.colorNeutralBackground1
].join(", ")

/** How wide it is where there is room. On a phone, everything in it shrinks. */
export const FAN_WIDTH = 440
const FAN_HEIGHT = 232

export const usePictureFanStyles = makeStyles({
  fan: {
    position: "relative",
    width: `${FAN_WIDTH}px`,
    maxWidth: "100%",
    aspectRatio: `${FAN_WIDTH} / ${FAN_HEIGHT}`,
    containerType: "inline-size",
    borderRadius: tokens.borderRadius3XLarge,
    background,
    overflow: "hidden"
  },
  sheet: { boxShadow: tokens.shadow16 },
  badge: {
    position: "absolute",
    left: "50%",
    bottom: `${(100 * 16) / FAN_HEIGHT}%`,
    transform: "translateX(-50%) scale(1.6)",
    zIndex: 5,
    display: "flex",
    background: tokens.colorNeutralBackground1,
    borderRadius: "50%",
    boxShadow: tokens.shadow8,
    "@container (max-width: 360px)": { transform: "translateX(-50%) scale(1.2)" }
  }
})
