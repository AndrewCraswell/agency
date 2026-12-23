import { MessageBar, MessageBarBody, MessageBarTitle, type MessageBarIntent } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useInlineMessageStyles } from "./InlineMessage.styles.ts"

export interface InlineMessageProps {
  intent: MessageBarIntent
  title?: string
  children: ReactNode
}

export function InlineMessage({ intent, title, children }: InlineMessageProps) {
  const classes = useInlineMessageStyles()

  return (
    <MessageBar intent={intent} className={classes.bar}>
      <MessageBarBody>
        {title && <MessageBarTitle>{title}</MessageBarTitle>}
        {children}
      </MessageBarBody>
    </MessageBar>
  )
}
