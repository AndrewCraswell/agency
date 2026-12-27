import { Button, Spinner, type ButtonProps } from "@fluentui/react-components"

export interface ActionButtonProps {
  label: string
  /** Such as "Joining…". */
  busyLabel: string
  isBusy: boolean
  hasFailed?: boolean
  size?: ButtonProps["size"]
  /** Without it, the button sends the form around it. */
  onClick?: () => void
}

/** What to do first on a page. It says how that goes, too. */
export function ActionButton({ label, busyLabel, isBusy, hasFailed = false, size, onClick }: ActionButtonProps) {
  const idleLabel = hasFailed ? "Try again" : label

  return (
    <Button
      type={onClick ? "button" : "submit"}
      size={size}
      appearance="primary"
      icon={isBusy ? <Spinner size="tiny" aria-hidden /> : undefined}
      disabledFocusable={isBusy}
      onClick={onClick}
    >
      {isBusy ? busyLabel : idleLabel}
    </Button>
  )
}
