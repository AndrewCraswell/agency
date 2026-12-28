import { Body1, Caption1, ListItem, mergeClasses } from "@fluentui/react-components"
import type { MouseEvent } from "react"
import type { Conversation, RunDetails } from "../../../../../../review/model.ts"
import {
  describeReplies,
  isHoldingUp,
  linkToConversation
} from "../../../../../shared/components/Conversation/Conversation.utils.ts"
import { CoverLink } from "../../../../../shared/components/CoverLink/CoverLink.tsx"
import { MarkedAvatar } from "../../../../../shared/components/MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { UnreadDot } from "../../../../../shared/components/UnreadDot/UnreadDot.tsx"
import { useAge } from "../../../../../shared/hooks/useAge.ts"
import { isPlainClick } from "../../../../../shared/isPlainClick.ts"
import { describeSubject } from "./Comments.utils.ts"
import { ConversationPicture } from "./ConversationPicture.tsx"
import { useConversationRowStyles } from "./ConversationRow.styles.ts"

export interface ConversationRowProps {
  run: RunDetails
  conversation: Conversation
  /** Below a line that already says which story it is about. */
  isInside?: boolean
  /** What a plain click does. It stays on the page when the conversation is about what is on screen. */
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

  function handleClick(event: MouseEvent) {
    if (isPlainClick(event)) {
      event.preventDefault()
      onOpen()
    }
  }

  const author = (
    <MarkedAvatar
      name={first.author.name}
      size={24}
      mark={verdict ?? (isHoldingUp(conversation) ? "blocking" : undefined)}
    />
  )

  return (
    <ListItem className={mergeClasses(classes.row, isInside && classes.inside)}>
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
          <CoverLink address={linkToConversation(run.id, conversation)} onClick={handleClick}>
            <Body1 block wrap={false} truncate className={classes.subject}>
              <span className={classes.title}>{isInside ? first.author.name : title}</span>
              {!isInside && subtitle && <span className={classes.subtitle}> {subtitle}</span>}
            </Body1>
          </CoverLink>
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
