import {
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  type MessageBarIntent
} from "@fluentui/react-components"
import { Dismiss20Regular } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import { Hint } from "../Hint/Hint.tsx"
import { useInlineMessageStyles } from "./InlineMessage.styles.ts"

export interface InlineMessageProps {
  intent: MessageBarIntent
  title?: string
  action?: { label: string; onClick: () => void }
  /** Left out for messages that have to stay. */
  onDismiss?: () => void
  children?: ReactNode
}

export function InlineMessage({ intent, title, action, onDismiss, children }: InlineMessageProps) {
  const classes = useInlineMessageStyles()

  return (
    <MessageBar intent={intent} className={classes.bar}>
      <MessageBarBody>
        {title && <MessageBarTitle>{title}</MessageBarTitle>}
        {children}
      </MessageBarBody>
      {(action || onDismiss) && (
        <MessageBarActions
          containerAction={
            onDismiss && (
              <Hint label="Dismiss">
                <Button appearance="transparent" icon={<Dismiss20Regular />} onClick={onDismiss} />
              </Hint>
            )
          }
        >
          {action && (
            <Button size="small" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </MessageBarActions>
      )}
    </MessageBar>
  )
}
