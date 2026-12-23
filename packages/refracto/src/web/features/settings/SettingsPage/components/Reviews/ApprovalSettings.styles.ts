import { makeStyles } from "@fluentui/react-components"
import { LIGHT_TABLE } from "../../../../../shared/surfaces.ts"

export const useApprovalSettingsStyles = makeStyles({
  choices: { gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))" },
  table: { position: "absolute", inset: "0", display: "grid", placeItems: "center", background: LIGHT_TABLE }
})
