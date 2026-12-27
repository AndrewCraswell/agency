import { makeStyles, tokens } from "@fluentui/react-components"

export const useSceneBadgeStyles = makeStyles({
  card: {
    display: "grid",
    placeItems: "center",
    width: "104px",
    height: "104px",
    boxSizing: "border-box",
    boxShadow: tokens.shadow28,
    // For the icons that don't come in this size.
    fontSize: "48px"
  },
  brand: { color: tokens.colorBrandForeground1 },
  neutral: { color: tokens.colorNeutralForeground1 },
  success: { color: tokens.colorStatusSuccessForeground1 },
  warning: { color: tokens.colorStatusWarningForeground3 },
  danger: { color: tokens.colorStatusDangerForeground1 }
})
