import { makeStyles, tokens } from "@fluentui/react-components"

export const useCommentPinsStyles = makeStyles({
  surface: { position: "absolute", inset: "0", zIndex: 2, touchAction: "none", cursor: "crosshair" },
  pointing: { cursor: "none" },
  pointer: { position: "absolute", zIndex: 5, pointerEvents: "none" },
  draft: { position: "absolute", zIndex: 5 },
  card: {
    width: "352px",
    maxWidth: "calc(100vw - 16px)",
    padding: "0",
    overflow: "hidden",
    boxSizing: "border-box",
    // The conversation has its own spacing, and its strips go from edge to edge.
    borderRadius: tokens.borderRadiusMedium
  }
})
