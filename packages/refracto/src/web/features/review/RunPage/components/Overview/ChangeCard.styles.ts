import { makeStyles, tokens } from "@fluentui/react-components"

const selectedShadow = `0 0 0 2px ${tokens.colorCompoundBrandStroke}, ${tokens.shadow8}`

export const useChangeCardStyles = makeStyles({
  card: { gap: "0", padding: "0", borderRadius: tokens.borderRadiusXLarge, cursor: "pointer" },
  quiet: {
    "& .change-checkbox": {
      opacity: 0,
      transitionProperty: "opacity",
      transitionDuration: tokens.durationFast
    },
    ":hover .change-checkbox": { opacity: 1 },
    ":focus-within .change-checkbox": { opacity: 1 },
    "@media (hover: none)": { "& .change-checkbox": { opacity: 1 } }
  },
  selected: {
    background: tokens.colorBrandBackground2,
    boxShadow: selectedShadow,
    ":hover": { background: tokens.colorBrandBackground2, boxShadow: selectedShadow },
    ":active": { background: tokens.colorBrandBackground2, boxShadow: selectedShadow }
  },
  checkbox: {
    background: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusMedium,
    boxShadow: tokens.shadow4
  },
  footer: { display: "flex", justifyContent: "space-between", gap: "12px", padding: "14px 16px" },
  smallFooter: { padding: "10px 14px" },
  words: { display: "grid", minWidth: "0" },
  title: {
    justifyContent: "start",
    minWidth: "0",
    minHeight: "20px",
    padding: "0",
    border: "0"
  }
})
