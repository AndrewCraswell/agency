import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

/** Below this, the pictures go under the steps. */
export const STACKED = "@media (max-width: 1000px)"

export const useFirstRunPageStyles = makeStyles({
  page: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 330px) minmax(0, 1fr)",
    alignItems: "start",
    gap: "40px",
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    padding: "40px 52px 56px 40px",
    boxSizing: "border-box",
    [STACKED]: {
      gridTemplateColumns: "minmax(0, 1fr)",
      alignContent: "start",
      padding: "32px clamp(16px, 4vw, 40px) 40px"
    },
    [PHONE]: { gap: "32px" }
  },
  column: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "24px" }
})
