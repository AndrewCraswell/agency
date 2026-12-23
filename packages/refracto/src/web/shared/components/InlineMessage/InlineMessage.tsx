import {
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  type MessageBarIntent
} from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useInlineMessageStyles } from "./InlineMessage.styles.ts"

export interface InlineMessageProps {
  intent: MessageBarIntent
  title?: string
  action?: { label: string; onClick: () => void }
  children?: ReactNode
}

export function InlineMessage({ intent, title, action, children }: InlineMessageProps) {
  const classes = useInlineMessageStyles()

  return (
    <MessageBar intent={intent} className={classes.bar}>
      <MessageBarBody>
        {title && <MessageBarTitle>{title}</MessageBarTitle>}
        {children}
      </MessageBarBody>
      {action && (
        <MessageBarActions>
          <Button size="small" onClick={action.onClick}>
            {action.label}
          </Button>
        </MessageBarActions>
      )}
    </MessageBar>
  )
}
