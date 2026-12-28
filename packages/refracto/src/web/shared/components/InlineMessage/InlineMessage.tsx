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
import type { PageLink } from "../../hooks/usePageLink.ts"
import { Hint } from "../Hint/Hint.tsx"
import { useInlineMessageStyles } from "./InlineMessage.styles.ts"

export interface InlineMessageProps {
  intent: MessageBarIntent
  title?: string
  /** A button, a link to a page of the app, or a link to another website. */
  action?:
    | { label: string; onClick: () => void }
    | { label: string; link: PageLink }
    | { label: string; href: string; opensTab?: boolean }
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
          {action && "onClick" in action && (
            <Button size="small" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
          {action && "link" in action && (
            <Button as="a" {...action.link} size="small">
              {action.label}
            </Button>
          )}
          {action && "href" in action && (
            <Button
              as="a"
              size="small"
              href={action.href}
              {...(action.opensTab && { target: "_blank", rel: "noreferrer" })}
            >
              {action.label}
            </Button>
          )}
        </MessageBarActions>
      )}
    </MessageBar>
  )
}
