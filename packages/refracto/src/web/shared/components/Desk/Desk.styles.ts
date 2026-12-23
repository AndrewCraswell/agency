import { makeStyles } from "@fluentui/react-components"

export const useDeskStyles = makeStyles({
  desk: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    justifyItems: "center",
    alignItems: "center",
    padding: "0 20px",
    overflow: "hidden",
    position: "relative",
    flex: "none"
  }
})
