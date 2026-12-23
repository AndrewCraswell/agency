import { makeStyles, tokens } from "@fluentui/react-components"
import { fade, LIGHT_TABLE } from "../../../../../shared/surfaces.ts"

export const useViewPictureStyles = makeStyles({
  table: {
    position: "absolute",
    inset: "0",
    background: LIGHT_TABLE,
    // Pointing at the picture shows what blinking looks like.
    "@media (prefers-reduced-motion: no-preference)": {
      ":hover [data-blinks]": {
        animationName: { "0%, 49%": { opacity: 1 }, "50%, 100%": { opacity: 0 } },
        animationDuration: "1.5s",
        animationIterationCount: "infinite"
      }
    }
  },
  layer: { position: "absolute", inset: "0" },
  part: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: "88%",
    transform: "translate(-50%, -50%)",
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: `0 0 0 1px ${fade("#000", 8)}, ${tokens.shadow8}`
  },
  left: { left: "25.8%", width: "45%" },
  right: { left: "74.2%", width: "45%" },
  cut: { clipPath: "inset(0 46% 0 0)", boxShadow: "none" },
  faded: { opacity: "0.55", boxShadow: "none" },
  behind: { width: "78%", transform: "translate(calc(-50% - 8px), calc(-50% - 9px))" },
  inFront: { width: "78%", transform: "translate(calc(-50% + 8px), calc(-50% + 9px))" },
  divider: {
    position: "absolute",
    left: "53.3%",
    top: "14%",
    bottom: "14%",
    width: "2px",
    marginLeft: "-1px",
    backgroundColor: tokens.colorBrandBackground
  },
  handle: {
    position: "absolute",
    left: "-8px",
    top: "calc(50% - 9px)",
    width: "18px",
    height: "18px",
    borderRadius: "50%",
    backgroundColor: tokens.colorBrandBackground,
    boxShadow: "0 0 0 2px #fff"
  }
})
