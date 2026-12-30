import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const useDataTableStyles = makeStyles({
  table: { minWidth: "0" },
  row: { position: "relative", minHeight: "68px", ":last-child": { borderBottomStyle: "none" } },
  // A link in a cell covers the row, and not only the cell.
  cell: { position: "static", minWidth: "0", paddingTop: "8px", paddingBottom: "8px" },
  wide: { "@media (max-width: 1359px)": { display: "none" } },
  extra: { [PHONE]: { display: "none" } }
})
