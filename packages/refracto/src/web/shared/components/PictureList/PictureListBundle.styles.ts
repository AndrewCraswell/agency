import { makeStyles, tokens } from "@fluentui/react-components"

export const usePictureListBundleStyles = makeStyles({
  heading: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "6px 10px",
    position: "relative",
    borderRadius: tokens.borderRadiusLarge,
    cursor: "pointer",
    ":hover": { background: tokens.colorNeutralBackground1Hover }
  },
  title: { flex: "1", minWidth: "0", overflowWrap: "anywhere" },
  currentTitle: { fontWeight: tokens.fontWeightSemibold },
  chevron: { flex: "none", color: tokens.colorNeutralForeground3 },
  more: { marginLeft: "24px", fontWeight: tokens.fontWeightRegular }
})
