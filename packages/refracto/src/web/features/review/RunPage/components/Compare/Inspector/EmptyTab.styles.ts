import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmptyTabStyles = makeStyles({
  root: { display: "grid", justifyItems: "center", padding: "64px 0 12px" },
  icon: {
    display: "grid",
    placeItems: "center",
    width: "64px",
    height: "64px",
    borderRadius: tokens.borderRadiusCircular,
    background: tokens.colorNeutralBackground4,
    color: tokens.colorNeutralForeground3
  },
  title: { margin: "8px 0 0" },
  text: { margin: "6px 0 0", color: tokens.colorNeutralForeground3, textWrap: "balance" }
})
