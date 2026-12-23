import { makeStyles } from "@fluentui/react-components"

export const useRunPicturesStyles = makeStyles({
  grid: {
    position: "absolute",
    inset: "0",
    display: "grid",
    gap: "24px",
    padding: "28px",
    boxSizing: "border-box"
  },
  picture: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    minWidth: "0",
    maxWidth: "none",
    height: "100%",
    padding: "0",
    border: "none",
    overflow: "visible"
  }
})
