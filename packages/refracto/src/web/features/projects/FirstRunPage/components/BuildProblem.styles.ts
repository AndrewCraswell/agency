import { makeStyles, tokens } from "@fluentui/react-components"
import { tintOf } from "../../../../shared/surfaces.ts"

export const useBuildProblemStyles = makeStyles({
  title: { margin: "0", overflowWrap: "anywhere" },
  fix: { padding: "20px", gap: "20px" },
  heading: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px" },
  icon: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "40px",
    height: "40px",
    borderRadius: tokens.borderRadiusXLarge,
    background: tintOf("feedback"),
    color: tokens.colorStatusWarningForeground3
  },
  words: { display: "grid", gap: "4px", flex: "1 1 220px", minWidth: "0", color: tokens.colorNeutralForeground2 },
  log: {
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
  scroller: {
    padding: "12px 0",
    overflowX: "auto",
    whiteSpace: "pre",
    scrollbarWidth: "thin",
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    lineHeight: "24px"
  },
  // As wide as the longest line, so that the color goes on when someone scrolls.
  lines: { display: "grid", width: "max-content", minWidth: "100%" },
  line: { padding: "0 16px" },
  error: { background: tokens.colorStatusDangerBackground1, color: tokens.colorStatusDangerForeground1 }
})
