import { makeStyles, tokens } from "@fluentui/react-components"

export const useCommitResultStyles = makeStyles({
  icon: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    background: tokens.colorNeutralBackground4,
    borderRadius: tokens.borderRadiusMedium
  }
})
