import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../shared/media.ts"

export const useProjectSearchStyles = makeStyles({
  search: { width: "280px", [PHONE]: { width: "100%", maxWidth: "none" } }
})
