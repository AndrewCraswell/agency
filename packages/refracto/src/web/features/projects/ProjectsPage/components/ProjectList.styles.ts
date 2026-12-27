import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useProjectListStyles = makeStyles({
  bar: { display: "flex", justifyContent: "space-between", gap: "12px" },
  search: { width: "320px", [PHONE]: { width: "100%", maxWidth: "none" } }
})
