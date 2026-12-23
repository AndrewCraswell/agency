import { tokens, type BadgeProps } from "@fluentui/react-components"
import { ErrorCircle20Filled, Info20Filled, Warning20Filled } from "@fluentui/react-icons"
import type { ReactElement } from "react"
import type { IssueLevel } from "../../../../review/model.ts"

export interface LevelLook {
  icon: ReactElement
  /** Follows the theme. */
  color: string
  /** For drawing on a picture, which doesn't follow the theme. */
  markColor: string
  badgeColor: BadgeProps["color"]
}

/** How each level looks, the same everywhere. */
export const levels: Record<IssueLevel, LevelLook> = {
  Critical: {
    icon: <ErrorCircle20Filled color={tokens.colorStatusDangerForeground1} />,
    color: tokens.colorStatusDangerForeground1,
    markColor: "#b10e1c",
    badgeColor: "danger"
  },
  Serious: {
    icon: <Warning20Filled color={tokens.colorStatusWarningForeground3} />,
    color: tokens.colorStatusWarningForeground3,
    markColor: "#8f4e00",
    badgeColor: "warning"
  },
  Moderate: {
    icon: <Info20Filled color={tokens.colorNeutralForeground3} />,
    color: tokens.colorNeutralForeground3,
    markColor: "#8f4e00",
    badgeColor: "informative"
  }
}
