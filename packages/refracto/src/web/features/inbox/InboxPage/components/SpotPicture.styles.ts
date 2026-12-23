import { makeStyles, tokens } from "@fluentui/react-components"

export const useSpotPictureStyles = makeStyles({
  place: { position: "relative" },
  sheet: { borderRadius: tokens.borderRadiusLarge, boxShadow: tokens.shadow16 },
  pin: { position: "absolute", display: "flex" }
})
