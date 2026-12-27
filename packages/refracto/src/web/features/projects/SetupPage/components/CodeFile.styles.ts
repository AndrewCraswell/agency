import { makeStyles, tokens } from "@fluentui/react-components"

export const useCodeFileStyles = makeStyles({
  file: {
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow4,
    background: tokens.colorNeutralBackground1,
    overflow: "hidden"
  },
  bar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    padding: "4px 4px 4px 16px",
    background: tokens.colorNeutralBackground3
  },
  name: { minWidth: "0", overflowWrap: "anywhere" },
  command: { minWidth: "0", overflowX: "auto", fontFamily: tokens.fontFamilyMonospace },
  code: {
    padding: "12px 0",
    overflowX: "auto",
    whiteSpace: "pre",
    scrollbarWidth: "thin",
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    lineHeight: "22px"
  },
  // As wide as the longest line, so that the color goes on when someone scrolls.
  lines: { display: "grid", width: "max-content", minWidth: "100%" },
  line: { display: "flex", paddingRight: "16px" },
  marked: { background: tokens.colorBrandBackground2 },
  number: {
    flex: "none",
    width: "40px",
    marginRight: "20px",
    textAlign: "end",
    userSelect: "none",
    color: tokens.colorNeutralForeground3
  },
  key: { color: tokens.colorPaletteRedForeground1 },
  text: { color: tokens.colorBrandForegroundLink }
})
