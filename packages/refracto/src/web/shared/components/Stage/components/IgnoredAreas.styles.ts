import { makeStyles, tokens } from "@fluentui/react-components"
import { fade, IGNORED_COLOR } from "../../../surfaces.ts"

const LINE = fade(IGNORED_COLOR, 96)

/** One line of 1 pixel every 8 pixels. The short fades at its sides keep it smooth. */
const LINES = `repeating-linear-gradient(135deg, ${LINE} 0 .25px, transparent .75px 7.25px, ${LINE} 7.75px 8px)`

export const useIgnoredAreasStyles = makeStyles({
  area: {
    position: "absolute",
    boxSizing: "border-box",
    border: `1px solid ${LINE}`,
    borderRadius: tokens.borderRadiusSmall,
    background: `${LINES} border-box, ${fade(IGNORED_COLOR, 20)}`
  }
})
