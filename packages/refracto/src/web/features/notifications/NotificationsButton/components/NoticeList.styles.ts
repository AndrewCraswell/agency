import { makeStyles, tokens } from "@fluentui/react-components"

export const useNoticeListStyles = makeStyles({
  day: { flex: "none", padding: "4px 4px 8px" },
  name: { display: "block", margin: "0", padding: "4px 12px", color: tokens.colorNeutralForeground2 },
  list: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)" },
  more: { display: "grid", justifyItems: "center", gap: "8px", flex: "none", padding: "4px 16px 16px" }
})
