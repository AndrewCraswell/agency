import { Body1Strong, mergeClasses } from "@fluentui/react-components"
import type { Change, Conversation, RunDetails } from "../../../../review/model.ts"
import { SaveSpot } from "../SaveSpot/SaveSpot.tsx"
import { ConversationActions } from "./components/ConversationActions.tsx"
import { ConversationStrip } from "./components/ConversationStrip.tsx"
import { MessageList } from "./components/MessageList.tsx"
import { ReplyBox } from "./components/ReplyBox.tsx"
import { headingOf } from "./Conversation.utils.ts"
import { useConversationCardStyles } from "./ConversationCard.styles.ts"
import { useMarkAsRead } from "./useMarkAsRead.ts"

export interface ConversationCardProps {
  run: RunDetails
  conversation: Conversation
  change?: Change
  /** Lets the next click on the picture be its new place. */
  onMove?: () => void
  onClose: () => void
}

/** A whole conversation in one small surface, next to the spot it is about. */
export function ConversationCard({ run, conversation, change, onMove, onClose }: ConversationCardProps) {
  const classes = useConversationCardStyles()
  const { resolved, isPartMissing, isBlocking } = conversation
  const hasStrip = Boolean(resolved) || isPartMissing || isBlocking
  useMarkAsRead(run.id, conversation)

  return (
    <SaveSpot>
      {(message) => (
        <div className={classes.root}>
          <div className={classes.heading}>
            <Body1Strong as="h3" truncate wrap={false} className={classes.title}>
              {headingOf(conversation)}
            </Body1Strong>
            <ConversationActions runId={run.id} conversation={conversation} onClose={onClose} />
          </div>
          {message}
          <ConversationStrip runId={run.id} conversation={conversation} onMove={onMove} />
          <div className={mergeClasses(classes.messages, !hasStrip && classes.line)}>
            <MessageList run={run} conversation={conversation} />
          </div>
          <div className={classes.reply}>
            <ReplyBox run={run} conversation={conversation} change={change} />
          </div>
        </div>
      )}
    </SaveSpot>
  )
}
