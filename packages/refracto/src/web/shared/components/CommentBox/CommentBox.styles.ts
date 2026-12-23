import { makeStyles, tokens } from "@fluentui/react-components"

/** Looks like a text area with tools inside it, so it draws the text area's border itself. */
export const useCommentBoxStyles = makeStyles({
  root: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)" },
  box: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderBottomColor: tokens.colorNeutralStrokeAccessible,
    borderRadius: tokens.borderRadiusMedium,
    background: tokens.colorNeutralBackground1,
    ":hover": {
      border: `1px solid ${tokens.colorNeutralStroke1Hover}`,
      borderBottomColor: tokens.colorNeutralStrokeAccessibleHover
    },
    "::after": {
      content: '""',
      position: "absolute",
      left: "-1px",
      right: "-1px",
      bottom: "-1px",
      height: tokens.borderRadiusMedium,
      borderBottom: `2px solid ${tokens.colorCompoundBrandStroke}`,
      borderRadius: `0 0 ${tokens.borderRadiusMedium} ${tokens.borderRadiusMedium}`,
      clipPath: "inset(calc(100% - 2px) 0 0 0)",
      transform: "scaleX(0)",
      transitionProperty: "transform",
      transitionDuration: tokens.durationUltraFast,
      pointerEvents: "none"
    },
    ":focus-within::after": { transform: "scaleX(1)", transitionDuration: tokens.durationNormal }
  },
  invalid: {
    border: `1px solid ${tokens.colorPaletteRedBorder2}`,
    borderBottomColor: tokens.colorPaletteRedBorder2,
    ":hover": {
      border: `1px solid ${tokens.colorPaletteRedBorder2}`,
      borderBottomColor: tokens.colorPaletteRedBorder2
    }
  },
  line: { display: "flex", alignItems: "center", minWidth: "0" },
  closedSend: { display: "flex", paddingRight: "4px" },
  problem: { display: "flex", alignItems: "center", gap: "8px", marginTop: "8px" },
  problemText: { flex: "1", color: tokens.colorPaletteRedForeground1 },
  menu: { width: "288px", padding: "4px", boxSizing: "border-box" }
})
