import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeLineStyles = makeStyles({
  root: {
    display: "block",
    padding: "6px 8px",
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground3,
    overflowWrap: "anywhere"
  }
})
