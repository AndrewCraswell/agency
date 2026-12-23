import { Body1, Caption1, ListItem, mergeClasses } from "@fluentui/react-components"
import type { Conversation, RunDetails } from "../../../../../../review/model.ts"
import { describeReplies, isHoldingUp } from "../../../../../shared/components/Conversation/Conversation.utils.ts"
import { MarkedAvatar } from "../../../../../shared/components/MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { UnreadDot } from "../../../../../shared/components/UnreadDot/UnreadDot.tsx"
import { useAge } from "../../../../../shared/hooks/useAge.ts"
import { describeSubject } from "./Comments.utils.ts"
import { ConversationPicture } from "./ConversationPicture.tsx"
import { useConversationRowStyles } from "./ConversationRow.styles.ts"

export interface ConversationRowProps {
  run: RunDetails
  conversation: Conversation
  /** Below a line that already says which story it is about. */
  isInside?: boolean
  onOpen: () => void
}

export function ConversationRow({ run, conversation, isInside = false, onOpen }: ConversationRowProps) {
  const classes = useConversationRowStyles()
  const ageOf = useAge()
  const { messages, isUnread, verdict } = conversation
  const [first] = messages
  const { title, subtitle } = describeSubject(run, conversation)
  const replies = describeReplies(conversation)

  if (!first) {
    return null
  }

  const author = (
    <MarkedAvatar
      name={first.author.name}
      size={24}
      mark={verdict ?? (isHoldingUp(conversation) ? "blocking" : undefined)}
    />
  )

  return (
    <ListItem className={mergeClasses(classes.row, isInside && classes.inside)} onAction={onOpen}>
      {isInside ? (
        author
      ) : (
        <span className={classes.picture}>
          <ConversationPicture run={run} conversation={conversation} />
          <span className={classes.author}>{author}</span>
        </span>
      )}
      <span className={classes.words}>
        <span className={classes.heading}>
          <Body1 wrap={false} truncate className={classes.subject}>
            <span className={classes.title}>{isInside ? first.author.name : title}</span>
            {!isInside && subtitle && <span className={classes.subtitle}> {subtitle}</span>}
          </Body1>
          {isUnread ? (
            <UnreadDot />
          ) : (
            <Quiet isSmall className={classes.age}>
              {ageOf(first.createdAt).replace(" ago", "")}
            </Quiet>
          )}
        </span>
        <Caption1 className={mergeClasses(classes.text, isUnread && classes.unread)}>{first.text}</Caption1>
        {replies && <Quiet isSmall>{replies}</Quiet>}
      </span>
    </ListItem>
  )
}
