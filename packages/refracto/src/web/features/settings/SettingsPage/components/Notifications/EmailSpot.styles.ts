import { makeStyles, tokens } from "@fluentui/react-components"

export const useEmailSpotStyles = makeStyles({
  table: { display: "grid", placeItems: "center", height: "176px" },
  picture: { position: "relative" },
  pin: {
    position: "absolute",
    display: "flex",
    transform: "translate(-50%, -50%)",
    borderRadius: "50%",
    boxShadow: `0 0 0 2px #fff, ${tokens.shadow8}`
  }
})
