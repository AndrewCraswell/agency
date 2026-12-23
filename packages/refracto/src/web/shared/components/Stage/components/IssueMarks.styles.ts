import { makeStyles, tokens } from "@fluentui/react-components"
import { fade } from "../../../surfaces.ts"

export const useIssueMarksStyles = makeStyles({
  mark: {
    position: "absolute",
    border: "1.5px solid currentColor",
    borderRadius: tokens.borderRadiusMedium,
    boxSizing: "border-box"
  },
  active: { border: "3px solid currentColor", boxShadow: `0 0 0 4px ${fade("currentColor", 20)}` },
  number: { position: "absolute", left: "-11px", top: "-13px", color: "#fff" }
})
