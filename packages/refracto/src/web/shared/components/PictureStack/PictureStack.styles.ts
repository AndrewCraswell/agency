import { makeStyles, tokens } from "@fluentui/react-components"

export const usePictureStackStyles = makeStyles({
  // A link that covers the row lies above all of its pictures.
  stack: { position: "relative", isolation: "isolate", width: "84px", height: "44px", flex: "none" },
  print: {
    position: "absolute",
    top: "0",
    width: "56px",
    height: "44px",
    borderRadius: tokens.borderRadiusMedium,
    outline: `2px solid ${tokens.colorNeutralBackground1}`,
    display: "grid",
    placeItems: "center",
    overflow: "hidden"
  },
  sheet: { borderRadius: "2px", boxShadow: tokens.shadow2 }
})
