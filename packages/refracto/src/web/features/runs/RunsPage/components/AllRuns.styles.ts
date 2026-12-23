import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../../../shared/media.ts"

export const useAllRunsStyles = makeStyles({
  filter: { width: "280px", [PHONE]: { width: "100%", maxWidth: "none" } },
  tabs: { margin: "-6px 0 8px -10px" }
})
