import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../surfaces.ts"

/** The rings lie on a picture, which keeps its own theme, so they don't follow the app's. */
export const GOOD_COLOR = "#107c10"
const BAD_COLOR = "#c50f1f"
const COLOR = "var(--ring-color)"

export const useRingsStyles = makeStyles({
  good: { "--ring-color": GOOD_COLOR },
  bad: { "--ring-color": BAD_COLOR },
  ring: {
    position: "absolute",
    border: `2px solid ${COLOR}`,
    borderRadius: tokens.borderRadiusMedium,
    boxSizing: "border-box",
    boxShadow: `0 0 0 4px ${fade(COLOR, 18)}`,
    pointerEvents: "none"
  },
  exact: {
    border: `1.5px solid ${COLOR}`,
    borderRadius: tokens.borderRadiusSmall,
    background: fade(COLOR, 10),
    boxShadow: "none"
  },
  label: {
    position: "absolute",
    transform: "translateY(-50%)",
    background: COLOR,
    color: "#fff",
    zIndex: 3,
    boxShadow: "0 0 0 2px #fff"
  },
  note: { position: "absolute", transform: "translateX(-50%)", zIndex: 4, width: "max-content" }
})
