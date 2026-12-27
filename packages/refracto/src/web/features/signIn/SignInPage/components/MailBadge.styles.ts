import { makeStyles, tokens } from "@fluentui/react-components"

export const useMailBadgeStyles = makeStyles({
  card: {
    display: "grid",
    placeItems: "center",
    width: "104px",
    height: "104px",
    boxSizing: "border-box",
    boxShadow: tokens.shadow28,
    color: tokens.colorBrandForeground1
  }
})
