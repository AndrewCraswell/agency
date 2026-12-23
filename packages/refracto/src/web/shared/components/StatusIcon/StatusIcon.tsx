import { tokens } from "@fluentui/react-components"
import {
  AddCircle20Filled,
  CheckmarkCircle20Filled,
  CircleHalfFill20Filled,
  CommentError20Filled,
  DismissCircle20Filled,
  ErrorCircle20Filled,
  PulseRegular,
  SubtractCircle20Filled,
  Warning20Filled,
  type FluentIcon,
  type FluentIconsProps
} from "@fluentui/react-icons"

export type Status = "comment" | "error" | "failed" | "flaky" | "new" | "passed" | "removed" | "review" | "warning"

export interface StatusIconProps extends FluentIconsProps {
  status: Status
}

const LOOKS: Record<Status, { icon: FluentIcon; color: string; fontSize?: number }> = {
  comment: { icon: CommentError20Filled, color: tokens.colorStatusWarningForeground3 },
  error: { icon: ErrorCircle20Filled, color: tokens.colorStatusWarningForeground3 },
  failed: { icon: DismissCircle20Filled, color: tokens.colorStatusDangerForeground1 },
  flaky: { icon: PulseRegular, color: tokens.colorNeutralForeground3, fontSize: 20 },
  new: { icon: AddCircle20Filled, color: tokens.colorBrandForeground1 },
  passed: { icon: CheckmarkCircle20Filled, color: tokens.colorStatusSuccessForeground1 },
  removed: { icon: SubtractCircle20Filled, color: tokens.colorNeutralForeground3 },
  review: { icon: CircleHalfFill20Filled, color: tokens.colorBrandForeground1 },
  warning: { icon: Warning20Filled, color: tokens.colorStatusWarningForeground3 }
}

/** The same icon and color for a status everywhere. The text next to it, or its label, says what it means. */
export function StatusIcon({ status, ...props }: StatusIconProps) {
  const { icon: Icon, ...look } = LOOKS[status]

  return <Icon {...look} role={props["aria-label"] ? "img" : undefined} {...props} />
}
