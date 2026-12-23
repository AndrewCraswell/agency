import { makeStyles } from "@fluentui/react-components"

export const useComponentPicturesStyles = makeStyles({
  // What doesn't fit wraps out of sight, so that no picture is cut off.
  pictures: { display: "flex", flexWrap: "wrap", gap: "8px", minWidth: "0", overflow: "hidden" }
})
