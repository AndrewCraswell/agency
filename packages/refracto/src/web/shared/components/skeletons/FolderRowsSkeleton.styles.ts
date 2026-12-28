import { makeStyles } from "@fluentui/react-components"

export const useFolderRowsSkeletonStyles = makeStyles({
  rows: { display: "grid", gap: "4px" },
  row: { display: "flex", alignItems: "center", gap: "12px", height: "44px", padding: "0 12px" },
  name: { flex: "1" },
  end: { width: "64px" }
})
