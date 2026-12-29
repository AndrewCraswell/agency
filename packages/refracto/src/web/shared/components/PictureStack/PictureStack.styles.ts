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
  status: {
    position: "absolute",
    top: "44px",
    display: "grid",
    borderRadius: tokens.borderRadiusCircular,
    background: tokens.colorNeutralBackground1,
    padding: "1px",
    transform: "translate(-75%, -75%)",
    zIndex: "4"
  },
  sheet: { borderRadius: "2px", boxShadow: tokens.shadow2 }
})
