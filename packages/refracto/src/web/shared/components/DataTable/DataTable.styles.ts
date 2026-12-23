import { makeStyles } from "@fluentui/react-components"
import { PHONE } from "../../media.ts"

export const useDataTableStyles = makeStyles({
  table: { minWidth: "0" },
  row: { minHeight: "68px", ":last-child": { borderBottomStyle: "none" } },
  link: { cursor: "pointer" },
  cell: { minWidth: "0" },
  wide: { "@media (max-width: 1359px)": { display: "none" } },
  extra: { [PHONE]: { display: "none" } }
})
