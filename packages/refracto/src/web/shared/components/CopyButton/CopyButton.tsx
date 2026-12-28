import { Button, type ButtonProps } from "@fluentui/react-components"
import { useClipboard } from "@mantine/hooks"

export interface CopyButtonProps extends Pick<ButtonProps, "appearance" | "className" | "icon"> {
  label: string
  text: string
}

const CONFIRMS_FOR_MS = 2000

/** Copies a text, and says so for a moment. */
export function CopyButton({ label, text, ...look }: CopyButtonProps) {
  const clipboard = useClipboard({ timeout: CONFIRMS_FOR_MS })

  return (
    <Button {...look} onClick={() => clipboard.copy(text)}>
      {clipboard.copied ? "Copied" : label}
    </Button>
  )
}
