import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../surfaces.ts"

export const useIssueMarksStyles = makeStyles({
  mark: {
    position: "absolute",
    border: "1.5px solid currentColor",
    borderRadius: tokens.borderRadiusMedium,
    boxSizing: "border-box"
  },
  active: { border: "2px solid currentColor", background: fade("currentColor", 8) },
  number: { position: "absolute", left: "-11px", top: "-13px", color: "#fff" }
})
