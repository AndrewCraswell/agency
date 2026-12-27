import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectPictureStyles = makeStyles({
  desk: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: tokens.borderRadiusMedium
  },
  sheet: { borderRadius: "2px", boxShadow: tokens.shadow2 },
  blank: {
    display: "grid",
    placeItems: "center",
    width: "42px",
    height: "32px",
    background: tokens.colorNeutralBackground1,
    borderRadius: "2px",
    boxShadow: tokens.shadow2
  }
})
