import { Body1Strong, Button, mergeClasses } from "@fluentui/react-components"
import { ArrowLeft20Regular } from "@fluentui/react-icons"
import type { ReactNode, Ref } from "react"
import type { Change, Conversation, RunDetails } from "../../../../review/model.ts"
import { Hint } from "../Hint/Hint.tsx"
import { SaveSpot } from "../SaveSpot/SaveSpot.tsx"
import { SidePanel } from "../SidePanel/SidePanel.tsx"
import { ConversationActions } from "./components/ConversationActions.tsx"
import { ConversationStrip } from "./components/ConversationStrip.tsx"
import { MessageList } from "./components/MessageList.tsx"
import { ReplyBox } from "./components/ReplyBox.tsx"
import { headingOf } from "./Conversation.utils.ts"
import { useConversationPanelStyles } from "./ConversationPanel.styles.ts"
import { useMarkAsRead } from "./useMarkAsRead.ts"

export interface ConversationPanelProps {
  run: RunDetails
  conversation: Conversation
  change?: Change
  /** After the other buttons at the top. */
  end?: ReactNode
  /** Back to the list, where there is one. */
  onBack?: () => void
  /** Lets the next click on the picture be its new place. */
  onMove?: () => void
  ref?: Ref<HTMLElement>
}

/** A whole conversation beside a picture, with the reply box always in reach at the bottom. */
export function ConversationPanel(props: ConversationPanelProps) {
  const { run, conversation, change, end, onBack, onMove, ref } = props
  const classes = useConversationPanelStyles()
  const { resolved, isPartMissing, isBlocking } = conversation
  const hasStrip = Boolean(resolved) || isPartMissing || isBlocking
  useMarkAsRead(run.id, conversation)

  return (
    <SaveSpot>
      {(message) => (
        <SidePanel ref={ref} label="Conversation">
          <div className={mergeClasses(classes.heading, onBack && classes.headingWithBack)}>
            {onBack && (
              <Hint label="All comments">
                <Button appearance="subtle" icon={<ArrowLeft20Regular />} onClick={onBack} />
              </Hint>
            )}
            <Body1Strong as="h2" truncate wrap={false} className={classes.title}>
              {headingOf(conversation)}
            </Body1Strong>
            <ConversationActions runId={run.id} conversation={conversation} />
            {end}
          </div>
          {message}
          <ConversationStrip runId={run.id} conversation={conversation} onMove={onMove} />
          <div className={mergeClasses(classes.messages, !hasStrip && classes.line)}>
            <MessageList run={run} conversation={conversation} />
          </div>
          <div className={classes.reply}>
            <ReplyBox run={run} conversation={conversation} change={change} />
          </div>
        </SidePanel>
      )}
    </SaveSpot>
  )
}
