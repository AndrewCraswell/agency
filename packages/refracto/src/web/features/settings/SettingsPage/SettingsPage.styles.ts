import { makeStyles, tokens } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useSettingsPageStyles = makeStyles({
  // The settings scroll on their own, so the list of pages stays in sight. A phone needs all its height for them.
  body: { display: "flex", flex: "1", minHeight: "0", [PHONE]: { flex: "none" } },
  narrow: { flexDirection: "column" },
  scroller: {
    flex: "1",
    minWidth: "0",
    minHeight: "0",
    padding: "4px 32px 56px",
    boxSizing: "border-box",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: `${tokens.colorNeutralStroke1} transparent`,
    [PHONE]: { flex: "none", padding: "4px 16px 32px", overflowY: "visible" }
  },
  content: {
    // The hidden inputs of the cards place themselves in here, instead of making the page longer.
    position: "relative",
    maxWidth: "1040px",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "40px",
    containerType: "inline-size"
  }
})
