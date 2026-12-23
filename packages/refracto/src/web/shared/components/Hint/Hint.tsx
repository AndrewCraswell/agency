import { Tooltip, type TooltipProps } from "@fluentui/react-components"

export interface HintProps {
  label: string
  /** The control already has a name, and this adds to it. */
  isDescription?: boolean
  children: TooltipProps["children"]
}

/** Names a control that only shows an icon, and says so to people who point at it. */
export function Hint({ label, isDescription = false, children }: HintProps) {
  return (
    <Tooltip content={label} relationship={isDescription ? "description" : "label"}>
      {children}
    </Tooltip>
  )
}
