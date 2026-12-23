import { makeStyles } from "@fluentui/react-components"
import { BEAM } from "../../../../../shared/surfaces.ts"

export const useEmailRunStyles = makeStyles({
  beam: { height: "176px", background: BEAM, overflow: "hidden" },
  sheet: { boxShadow: "0 14px 34px rgba(0, 12, 50, .38)" }
})
