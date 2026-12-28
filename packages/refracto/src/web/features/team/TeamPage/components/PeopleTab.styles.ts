import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const usePeopleTabStyles = makeStyles({
  bar: { display: "flex", gap: "12px", [PHONE]: { flexDirection: "column" } },
  search: { width: "320px", minWidth: "0", maxWidth: "none", [PHONE]: { width: "100%" } },
  team: { width: "200px", minWidth: "0", [PHONE]: { width: "100%" } },
  more: { justifySelf: "center" }
})
