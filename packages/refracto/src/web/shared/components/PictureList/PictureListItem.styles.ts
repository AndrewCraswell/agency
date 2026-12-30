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
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  inside: { padding: "6px 10px 6px 24px" },
  current: currentItem,
  name: { flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  words: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)" },
  currentTitle: { fontWeight: tokens.fontWeightSemibold }
})
