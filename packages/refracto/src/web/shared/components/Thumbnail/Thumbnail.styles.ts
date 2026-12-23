import { makeStyles, tokens } from "@fluentui/react-components"

export const useThumbnailStyles = makeStyles({
  frame: {
    flex: "none",
    borderRadius: tokens.borderRadiusMedium,
    display: "grid",
    placeItems: "center",
    padding: "4px",
    boxSizing: "border-box",
    overflow: "hidden"
  },
  sheet: { borderRadius: "2px", boxShadow: tokens.shadow2 }
})
