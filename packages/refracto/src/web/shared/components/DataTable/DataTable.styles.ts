import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const useDataTableStyles = makeStyles({
  table: { minWidth: "0" },
  row: { minHeight: "68px" },
  link: { cursor: "pointer" },
  cell: { minWidth: "0" },
  extra: { [PHONE]: { display: "none" } }
})
