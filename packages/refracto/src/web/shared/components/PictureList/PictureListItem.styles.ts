import { makeStyles, tokens } from "@fluentui/react-components"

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
  current: {
    background: tokens.colorBrandBackground2,
    ":hover": { background: tokens.colorBrandBackground2 },
    "::before": {
      content: '""',
      position: "absolute",
      left: "0",
      top: "14px",
      bottom: "14px",
      width: "3px",
      borderRadius: "2px",
      background: tokens.colorCompoundBrandStroke
    }
  },
  words: { display: "grid", flex: "1", minWidth: "0" },
  currentTitle: { fontWeight: tokens.fontWeightSemibold }
})
