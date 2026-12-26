import { makeStyles, tokens } from "@fluentui/react-components"

export const useModePickerStyles = makeStyles({
  root: { padding: "16px 20px 18px", borderBottom: `1px solid ${tokens.colorNeutralStroke3}` },
  heading: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" },
  title: { margin: "0" },
  grid: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "14px 10px" },
  shot: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    gap: "6px",
    width: "100%",
    minWidth: "0",
    maxWidth: "none",
    height: "auto",
    padding: "0",
    border: "0",
    textAlign: "start",
    overflow: "visible"
  },
  desk: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "60px",
    borderRadius: tokens.borderRadiusLarge,
    overflow: "hidden"
  },
  currentDesk: { outline: `2px solid ${tokens.colorCompoundBrandStroke}`, outlineOffset: "2px" },
  sheet: { borderRadius: "3px", boxShadow: tokens.shadow2 },
  unchanged: { opacity: 0.55 },
  verdict: {
    position: "absolute",
    top: "4px",
    right: "4px",
    display: "grid",
    borderRadius: tokens.borderRadiusCircular,
    background: tokens.colorNeutralBackground1
  },
  words: { display: "grid", minWidth: "0" },
  name: { color: tokens.colorNeutralForeground1, overflowWrap: "anywhere" },
  currentName: { color: tokens.colorBrandForeground1 },
  size: {
    color: tokens.colorNeutralForeground2,
    fontWeight: tokens.fontWeightRegular,
    whiteSpace: "nowrap"
  },
  changed: { color: tokens.colorPaletteRedForeground1 },
  new: { color: tokens.colorBrandForeground1 },
  note: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightRegular },
  more: { marginTop: "10px", marginLeft: "-8px" }
})
