import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../../shared/surfaces.ts"

export const useComponentWallStyles = makeStyles({
  frame: {
    flex: "1",
    minWidth: "0",
    margin: "28px 28px 28px 0",
    position: "relative",
    background: `linear-gradient(135deg, ${fade(tokens.colorPaletteBlueBackground2, 69)}, ${fade(tokens.colorPaletteLavenderBackground2, 63)}), ${tokens.colorNeutralBackground1}`,
    borderRadius: "24px",
    boxShadow: tokens.shadow28,
    overflow: "hidden",
    containerType: "size"
  },
  wall: {
    position: "absolute",
    left: "62%",
    top: "51%",
    // Always large enough to reach over every edge of the frame, whatever shape the window has.
    width: "max(137cqw, 125cqh)",
    aspectRatio: "22 / 29",
    minHeight: "0",
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    alignItems: "start",
    gap: "1.5%",
    transform: "translate(-50%, -50%) rotate(-6deg)"
  },
  tile: {
    marginBottom: "6.3%",
    padding: "8.7%",
    borderRadius: tokens.borderRadius2XLarge,
    boxShadow: tokens.shadow16
  },
  picture: {
    display: "block",
    width: "100%",
    height: "auto",
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: tokens.shadow16
  }
})
