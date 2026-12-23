import { makeStyles } from "@fluentui/react-components"
import { CHANGE_COLOR } from "../../../../shared/surfaces.ts"

export const usePicturePartStyles = makeStyles({
  part: { position: "relative", display: "block", overflow: "hidden" },
  area: {
    position: "absolute",
    border: `1.5px solid ${CHANGE_COLOR}`,
    borderRadius: "3px",
    boxSizing: "border-box"
  }
})
