import { makeStyles, tokens } from "@fluentui/react-components"
import { CANVAS, fade, LIGHT_TABLE } from "../../../../../shared/surfaces.ts"

const place = { width: "12px", height: "12px", borderRadius: "3px" } as const

export const useThemePictureStyles = makeStyles({
  fill: { position: "absolute", inset: "0" },
  canvas: { position: "absolute", inset: "0", background: CANVAS },
  bar: { position: "absolute", left: "14px", right: "14px", top: "9px", display: "flex", alignItems: "center" },
  search: {
    width: "38%",
    height: "9px",
    margin: "0 auto",
    borderRadius: "3px",
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow2
  },
  face: {
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    backgroundColor: tokens.colorPalettePeachBackground2
  },
  rail: { position: "absolute", left: "14px", top: "36px", display: "grid", gap: "9px" },
  openPlace: { ...place, backgroundColor: tokens.colorBrandBackground },
  place: { ...place, backgroundColor: tokens.colorNeutralForeground4, opacity: "0.55" },
  page: {
    position: "absolute",
    inset: "32px 0 0 40px",
    borderTopLeftRadius: "10px",
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow8,
    overflow: "hidden"
  },
  title: {
    position: "absolute",
    left: "16px",
    top: "14px",
    width: "30%",
    height: "8px",
    borderRadius: "3px",
    backgroundColor: tokens.colorNeutralForeground2
  },
  table: {
    position: "absolute",
    inset: "34px 16px -10px",
    borderRadius: "8px",
    background: LIGHT_TABLE,
    overflow: "hidden"
  },
  picture: {
    position: "absolute",
    left: "50%",
    top: "45%",
    width: "58%",
    transform: "translate(-50%, -50%)",
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: `0 0 0 1px ${fade("#000", 8)}, ${tokens.shadow8}`
  }
})
