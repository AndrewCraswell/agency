import { makeStyles, tokens } from "@fluentui/react-components"

export const useSettingIconStyles = makeStyles({
  icon: {
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    flex: "none",
    borderRadius: tokens.borderRadiusXLarge,
    color: tokens.colorBrandForeground1
  }
})
