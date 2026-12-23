import { makeStyles } from "@fluentui/react-components"

export const useNoticeHeaderStyles = makeStyles({
  header: { display: "flex", alignItems: "center", flex: "none", gap: "8px", minHeight: "38px" },
  title: { display: "block", minWidth: "0", margin: "0" },
  space: { flex: "1" }
})
