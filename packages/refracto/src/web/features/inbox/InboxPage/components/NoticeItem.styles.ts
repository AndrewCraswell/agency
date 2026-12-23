import { makeStyles, tokens } from "@fluentui/react-components"
import { currentItem } from "../../../../shared/currentItem.ts"

export const useNoticeItemStyles = makeStyles({
  item: {
    display: "flex",
    alignItems: "start",
    gap: "14px",
    padding: "12px 10px 12px 14px",
    position: "relative",
    borderRadius: tokens.borderRadiusLarge,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  current: currentItem,
  words: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", flex: "1", minWidth: "0" },
  heading: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
  event: { display: "block", minWidth: "0" },
  unread: { fontWeight: tokens.fontWeightSemibold },
  text: { display: "block", minWidth: "0", color: tokens.colorNeutralForeground2 }
})
