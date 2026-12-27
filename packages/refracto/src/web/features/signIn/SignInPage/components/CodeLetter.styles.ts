import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"
import { tintOf } from "../../../../shared/surfaces.ts"

export const useCodeLetterStyles = makeStyles({
  card: { width: "100%", maxWidth: "480px", boxSizing: "border-box", boxShadow: tokens.shadow64 },
  sender: {
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    borderRadius: tokens.borderRadiusCircular,
    background: tintOf("overlays")
  },
  now: { color: tokens.colorBrandForeground1 },
  body: { display: "grid", justifyItems: "center", gap: "24px", padding: "20px 0 12px" },
  digits: { display: "flex", justifyContent: "center", width: "100%", gap: "10px", [PHONE]: { gap: "6px" } },
  digit: {
    display: "grid",
    placeItems: "center",
    flex: "0 1 48px",
    height: "60px",
    borderRadius: tokens.borderRadiusLarge,
    [PHONE]: { flexBasis: "34px", height: "44px" },
    "::before": {
      content: '""',
      width: "12px",
      height: "12px",
      borderRadius: tokens.borderRadiusCircular,
      background: tokens.colorBrandBackground
    }
  },
  early: { background: tintOf("actions") },
  late: { background: tintOf("overlays"), "::before": { background: tokens.colorPalettePurpleForeground2 } }
})
