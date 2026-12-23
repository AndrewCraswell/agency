import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../surfaces.ts"

const background = [
  `linear-gradient(120deg, ${fade(tokens.colorPaletteBlueBackground2, 50)}`,
  `${fade(tokens.colorPaletteLavenderBackground2, 50)} 60%`,
  `${fade(tokens.colorPaletteMagentaBackground2, 40)})`,
  tokens.colorNeutralBackground1
].join(", ")

export const usePictureFanStyles = makeStyles({
  fan: {
    position: "relative",
    width: "440px",
    maxWidth: "100%",
    height: "232px",
    borderRadius: tokens.borderRadius3XLarge,
    background,
    overflow: "hidden"
  },
  place: { position: "absolute" },
  sheet: { boxShadow: tokens.shadow16 },
  badge: {
    position: "absolute",
    left: "50%",
    bottom: "16px",
    transform: "translateX(-50%) scale(1.6)",
    zIndex: 5,
    display: "flex",
    background: tokens.colorNeutralBackground1,
    borderRadius: "50%",
    boxShadow: tokens.shadow8
  }
})
