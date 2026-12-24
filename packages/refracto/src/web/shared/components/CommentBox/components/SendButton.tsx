import { Button, Spinner } from "@fluentui/react-components"
import { Send16Filled } from "@fluentui/react-icons"
import { Hint } from "../../Hint/Hint.tsx"
import { useSendButtonStyles } from "./SendButton.styles.ts"

export interface SendButtonProps {
  isSending: boolean
  isDisabled: boolean
  onSend: () => void
}

export function SendButton({ isSending, isDisabled, onSend }: SendButtonProps) {
  const classes = useSendButtonStyles()

  return (
    <Hint label={isSending ? "Sending" : "Send (Enter)"}>
      <Button
        size="small"
        appearance="primary"
        icon={isSending ? <Spinner size="extra-tiny" aria-hidden /> : <Send16Filled />}
        disabledFocusable={isDisabled || isSending}
        className={classes.button}
        onClick={onSend}
      />
    </Hint>
  )
}
