import { makeStyles, tokens } from "@fluentui/react-components"
import { currentItem } from "../../currentItem.ts"

export const usePictureListItemStyles = makeStyles({
  item: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "8px 10px",
    position: "relative",
    borderRadius: tokens.borderRadiusLarge,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  inside: { padding: "6px 10px 6px 24px" },
  current: currentItem,
  words: { display: "grid", flex: "1", minWidth: "0" },
  firstLine: { display: "flex", alignItems: "center", gap: "8px", minWidth: "0" },
  title: { flex: "1", minWidth: "0" },
  note: { flex: "none", whiteSpace: "nowrap" },
  currentTitle: { fontWeight: tokens.fontWeightSemibold }
})
