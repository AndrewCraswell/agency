import { makeStyles, tokens } from "@fluentui/react-components"

export const useViewControlsStyles = makeStyles({
  panel: {
    position: "absolute",
    left: "50%",
    top: "14px",
    transform: "translateX(-50%)",
    flexDirection: "row",
    alignItems: "center",
    gap: "8px",
    width: "max-content",
    padding: "4px 14px",
    boxShadow: tokens.shadow16,
    zIndex: 6
  },
  blink: { gap: "4px", padding: "4px 6px" },
  slider: { width: "160px" }
})
