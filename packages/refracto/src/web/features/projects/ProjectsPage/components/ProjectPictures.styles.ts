import { makeStyles, tokens } from "@fluentui/react-components"

export const useProjectPicturesStyles = makeStyles({
  sheets: { display: "block", position: "relative", width: "100%", height: "100%" },
  sheet: {
    display: "grid",
    placeItems: "center",
    position: "absolute",
    transform: "translate(-50%, -50%)",
    background: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: tokens.shadow8
  },
  lower: { opacity: 0.6 }
})
