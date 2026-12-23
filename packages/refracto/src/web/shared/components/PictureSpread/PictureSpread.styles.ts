import { makeStyles } from "@fluentui/react-components"

export const usePictureSpreadStyles = makeStyles({
  root: {
    display: "block",
    position: "relative",
    width: "100%",
    height: "100%",
    // Keeps the order of the pictures to itself.
    isolation: "isolate"
  },
  place: { position: "absolute" }
})
