import { makeStyles, tokens } from "@fluentui/react-components"
import { LIGHT_TABLE } from "../../../surfaces.ts"

export const useOldPictureDialogStyles = makeStyles({
  surface: { maxWidth: "760px" },
  table: {
    display: "grid",
    placeItems: "center",
    padding: "56px 32px 32px",
    borderRadius: tokens.borderRadiusXLarge,
    background: LIGHT_TABLE
  },
  sheet: { position: "relative", display: "flex", maxWidth: "100%" },
  picture: {
    maxWidth: "100%",
    height: "auto",
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow16
  },
  pin: { position: "absolute", transform: "translateY(-100%)", display: "flex" }
})
