import { makeStyles, shorthands, tokens } from "@fluentui/react-components"
import { fade } from "../../../surfaces.ts"

export const usePartBoxStyles = makeStyles({
  box: {
    position: "absolute",
    zIndex: 2,
    boxSizing: "border-box",
    border: `2px solid ${tokens.colorBrandStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    background: fade(tokens.colorBrandBackground, 5),
    pointerEvents: "none"
  },
  dashed: { ...shorthands.borderStyle("dashed"), background: fade(tokens.colorBrandBackground, 8) },
  name: {
    position: "absolute",
    left: "-2px",
    bottom: "100%",
    marginBottom: "3px",
    border: "none",
    background: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    whiteSpace: "nowrap"
  }
})
