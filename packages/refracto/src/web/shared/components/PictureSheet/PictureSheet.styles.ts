import { makeStyles, tokens } from "@fluentui/react-components"
import { CHANGE_COLOR, fade } from "../../surfaces.ts"

export const usePictureSheetStyles = makeStyles({
  sheet: {
    position: "relative",
    display: "block",
    maxWidth: "100%",
    flex: "none",
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: `0 0 0 1px ${fade(tokens.colorNeutralForeground1, 7)}, ${tokens.shadow8}`,
    overflow: "hidden",
    isolation: "isolate"
  },
  area: {
    position: "absolute",
    border: `1.5px solid ${CHANGE_COLOR}`,
    borderRadius: "3px",
    boxSizing: "border-box"
  },
  before: { position: "absolute", inset: "0" },
  divider: {
    position: "absolute",
    top: "0",
    bottom: "0",
    width: "2px",
    background: "#fff",
    boxShadow: "0 0 0 1px rgba(0, 0, 0, .45), 0 0 8px rgba(0, 0, 0, .25)"
  }
})
