import { Button, Divider } from "@fluentui/react-components"
import { ChevronDown20Regular } from "@fluentui/react-icons"
import { uniqBy } from "es-toolkit"
import { Fragment, useState } from "react"
import type { Conversation, Message, RunDetails } from "../../../../../review/model.ts"
import { AvatarStack } from "../../AvatarStack/AvatarStack.tsx"
import { foldMessages } from "../Conversation.utils.ts"
import { MessageItem } from "./MessageItem.tsx"
import { useMessageListStyles } from "./MessageList.styles.ts"

export interface MessageListProps {
  run: RunDetails
  conversation: Conversation
}

/** Everything that was said, with a line above what is new. */
export function MessageList({ run, conversation }: MessageListProps) {
  const classes = useMessageListStyles()
  const { messages } = conversation
  const [showsAll, setShowsAll] = useState(false)
  // Opening the conversation counts as reading it, and the line still has to stay where it was.
  const [firstNewId] = useState(() => messages.find(({ isNew }) => isNew)?.id)
  const { first, folded, last } = showsAll ? { first: messages, folded: [], last: [] } : foldMessages(messages)

  const renderMessage = (message: Message) => (
    <Fragment key={message.id}>
      {message.id === firstNewId && message !== messages[0] && (
        <li>
          <Divider appearance="brand">New</Divider>
        </li>
      )}
      <MessageItem run={run} conversation={conversation} message={message} />
    </Fragment>
  )

  return (
    <ul className={classes.list}>
      {first.map(renderMessage)}
      {folded.length > 0 && (
        <li>
          <Button
            appearance="subtle"
            icon={<ChevronDown20Regular />}
            iconPosition="after"
            className={classes.folded}
            onClick={() => setShowsAll(true)}
          >
            <span className={classes.foldedText}>
              <AvatarStack
                people={uniqBy(
                  folded.map(({ author }) => author),
                  ({ id }) => id
                )}
              />
              {folded.length} earlier replies
            </span>
          </Button>
        </li>
      )}
      {last.map(renderMessage)}
    </ul>
  )
}
