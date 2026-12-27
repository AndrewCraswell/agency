import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

/** Below this, the file goes under the choices. */
const STACKED = "@media (max-width: 1100px)"

export const useSetupPageStyles = makeStyles({
  heading: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 12px" },
  title: { margin: "0" },
  facts: { display: "flex", flexWrap: "wrap", gap: "4px 20px", color: tokens.colorNeutralForeground2 },
  fact: { display: "inline-flex", alignItems: "center", gap: "6px" },
  page: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 5fr) minmax(0, 7fr)",
    alignItems: "start",
    gap: "40px",
    flex: "1",
    minHeight: "0",
    overflowY: "auto",
    padding: "36px 40px 56px",
    maxWidth: "1480px",
    boxSizing: "border-box",
    [STACKED]: {
      gridTemplateColumns: "minmax(0, 1fr)",
      alignContent: "start",
      padding: "28px clamp(16px, 4vw, 40px) 40px"
    },
    [PHONE]: { gap: "32px" }
  },
  column: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "16px" },
  columnTitle: { margin: "0" }
})
