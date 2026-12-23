import { Button, Spinner } from "@fluentui/react-components"
import { Send16Filled, Send20Regular } from "@fluentui/react-icons"
import { Hint } from "../../Hint/Hint.tsx"
import { useSendButtonStyles } from "./SendButton.styles.ts"

export interface SendButtonProps {
  /** Someone is using the box, so the button stands out. */
  isOpen: boolean
  isSending: boolean
  isDisabled: boolean
  onSend: () => void
}

export function SendButton({ isOpen, isSending, isDisabled, onSend }: SendButtonProps) {
  const classes = useSendButtonStyles()
  const icon = isOpen ? <Send16Filled /> : <Send20Regular />

  return (
    <Hint label={isSending ? "Sending" : "Send (Enter)"}>
      <Button
        size="small"
        appearance={isOpen ? "primary" : "subtle"}
        icon={isSending ? <Spinner size="extra-tiny" aria-hidden /> : icon}
        disabledFocusable={isDisabled || isSending}
        className={classes.button}
        onClick={onSend}
      />
    </Hint>
  )
}
