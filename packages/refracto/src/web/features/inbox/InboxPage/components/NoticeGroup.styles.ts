import { makeStyles, tokens } from "@fluentui/react-components"

export const useNoticeGroupStyles = makeStyles({
  root: { flex: "none", paddingTop: "12px" },
  heading: { display: "flex", alignItems: "center", gap: "8px", minHeight: "28px", padding: "0 10px" },
  title: { display: "block", flex: "1", minWidth: "0", margin: "0", color: tokens.colorNeutralForeground2 },
  list: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "2px" },
  more: { marginLeft: "6px", fontWeight: tokens.fontWeightRegular }
})
