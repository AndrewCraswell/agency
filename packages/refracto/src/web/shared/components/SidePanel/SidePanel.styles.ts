import { makeStyles, tokens } from "@fluentui/react-components"
import { COVERING } from "../../media.ts"

export const useSidePanelStyles = makeStyles({
  panel: {
    display: "flex",
    flexDirection: "column",
    flex: "none",
    width: "336px",
    minHeight: "0",
    boxSizing: "border-box",
    // It only takes the focus to keep someone's place.
    outlineStyle: "none",
    borderLeft: `1px solid ${tokens.colorNeutralStroke3}`,
    // Where there is no room beside anything, it covers it.
    [COVERING]: {
      position: "absolute",
      inset: "0",
      zIndex: 20,
      width: "auto",
      borderLeft: "none",
      background: tokens.colorNeutralBackground1
    }
  }
})
