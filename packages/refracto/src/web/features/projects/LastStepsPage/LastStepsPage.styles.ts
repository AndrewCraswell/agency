import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

/** Below this, the other Storybook goes under the steps. */
const STACKED = "@media (max-width: 1000px)"

export const useLastStepsPageStyles = makeStyles({
  page: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 800px) minmax(0, 424px)",
    // Rows keep their full height, because the page scrolls instead.
    gridAutoRows: "max-content",
    alignContent: "start",
    alignItems: "start",
    gap: "40px",
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    scrollbarWidth: "thin",
    padding: "40px",
    boxSizing: "border-box",
    [STACKED]: { gridTemplateColumns: "minmax(0, 800px)", padding: "32px clamp(16px, 4vw, 40px) 40px" },
    [PHONE]: { gap: "32px" }
  }
})
