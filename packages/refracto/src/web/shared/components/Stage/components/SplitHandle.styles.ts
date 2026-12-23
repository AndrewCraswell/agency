import { makeStyles } from "@fluentui/react-components"

/** It lies on pictures of any color, so it doesn't follow the app's theme. */
export const useSplitHandleStyles = makeStyles({
  handle: {
    position: "absolute",
    top: "0",
    bottom: "0",
    width: "40px",
    cursor: "ew-resize",
    display: "grid",
    justifyItems: "center",
    alignItems: "end",
    zIndex: 4
  },
  line: {
    position: "absolute",
    top: "0",
    bottom: "0",
    left: "19px",
    width: "2px",
    background: "#fff",
    boxShadow: "0 0 0 1px rgba(0, 0, 0, .45), 0 0 8px rgba(0, 0, 0, .25)"
  },
  knob: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    marginBottom: "-18px",
    borderRadius: "50%",
    background: "#fff",
    color: "#0f6cbd",
    boxShadow: "0 0 0 1px rgba(0, 0, 0, .12), 0 4px 12px rgba(0, 0, 0, .28)"
  }
})
