import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const useBackButtonStyles = makeStyles({
  button: { flex: "none", whiteSpace: "nowrap", [PHONE]: { minWidth: "32px", padding: "5px" } },
  // The name of the page needs the room more.
  label: { [PHONE]: { display: "none" } }
})
