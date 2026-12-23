import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../surfaces.ts"

const MOVED = ["left", "top", "width", "height"]

export const useStagePaneStyles = makeStyles({
  pane: { position: "relative", flex: "none", overflow: "hidden", touchAction: "none" },
  draggable: { cursor: "grab" },
  dragging: { cursor: "grabbing" },
  sheet: {
    position: "absolute",
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: `0 0 0 1px ${fade(tokens.colorNeutralForeground1, 8)}, ${tokens.shadow16}`
  },
  animated: {
    transitionProperty: MOVED.join(", "),
    transitionDuration: tokens.durationSlow,
    transitionTimingFunction: tokens.curveDecelerateMid
  },
  magnified: { cursor: "none" },
  commentable: { cursor: "crosshair" },
  paper: { position: "absolute", inset: "0", overflow: "hidden", borderRadius: "inherit" },
  tags: {
    position: "absolute",
    left: "16px",
    right: "16px",
    top: "16px",
    display: "flex",
    justifyContent: "space-between",
    pointerEvents: "none"
  }
})
