import { makeStyles, tokens } from "@fluentui/react-components"

export const useComparisonPreviewStyles = makeStyles({
  frame: {
    flex: "1",
    minWidth: "0",
    margin: "28px 28px 28px 0",
    position: "relative",
    background: "#f5f5f5",
    borderRadius: "24px",
    boxShadow: tokens.shadow28,
    overflow: "hidden",
    cursor: "none",
    "@media (max-width: 1000px)": { display: "none" }
  },
  canvas: { position: "absolute", left: "0", top: "0", transformOrigin: "0 0" },
  lens: { position: "absolute", left: "0", top: "0" },
  /** The lens glides back once the pointer is gone. */
  resting: {
    "@media (prefers-reduced-motion: no-preference)": {
      transitionProperty: "transform",
      transitionDuration: tokens.durationUltraSlow,
      transitionTimingFunction: tokens.curveDecelerateMid
    }
  },
  glass: {
    position: "absolute",
    inset: "0",
    borderRadius: "50%",
    background: "#f5f5f5",
    boxShadow: `0 0 0 4px #fff, ${tokens.shadow64}`,
    overflow: "hidden"
  },
  zoomed: { position: "absolute", left: "0", top: "0", transformOrigin: "0 0" },
  caption: {
    position: "absolute",
    left: "50%",
    bottom: "-20px",
    transform: "translateX(-50%)",
    boxShadow: tokens.shadow16,
    whiteSpace: "nowrap"
  }
})
