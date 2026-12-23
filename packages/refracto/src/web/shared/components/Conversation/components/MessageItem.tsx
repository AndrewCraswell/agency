import { Body1, Body1Strong, Button } from "@fluentui/react-components"
import { EmojiAdd20Regular } from "@fluentui/react-icons"
import { useRef, useState } from "react"
import type { Conversation, Message, RunDetails } from "../../../../../review/model.ts"
import { useAge } from "../../../hooks/useAge.ts"
import { useMe } from "../../../hooks/useMe.ts"
import { EmojiMenu } from "../../EmojiPicker/EmojiMenu.tsx"
import { MarkedAvatar } from "../../MarkedAvatar/MarkedAvatar.tsx"
import { MentionText } from "../../MentionText/MentionText.tsx"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { Reactions } from "../../Reactions/Reactions.tsx"
import { describeEmail } from "../Conversation.utils.ts"
import { useConversationActions } from "../useConversationActions.ts"
import { MessageEditor } from "./MessageEditor.tsx"
import { useMessageItemStyles } from "./MessageItem.styles.ts"
import { MessageMenu } from "./MessageMenu.tsx"

export interface MessageItemProps {
  run: RunDetails
  conversation: Conversation
  message: Message
}

/** What one person said, with what others think of it. */
export function MessageItem({ run, conversation, message }: MessageItemProps) {
  const classes = useMessageItemStyles()
  const ageOf = useAge()
  const { isMe, nameOf } = useMe()
  const { react, editMessage, deleteMessage } = useConversationActions(run.id, conversation)
  const smiley = useRef<HTMLButtonElement>(null)
  const [isEditing, setIsEditing] = useState(false)
  const { author, createdAt, text, mentions, pictures, reactions, isEdited, isDeleted, isEmailed } = message
  const isMine = isMe(author)
  const isFirst = message === conversation.messages[0]
  const mine = reactions.filter(({ people }) => people.some(isMe))
  const email = isEmailed ? describeEmail(message, author.id) : null

  function handleReact(emoji: string) {
    const own = mine.find((reaction) => reaction.emoji === emoji)

    // The last person who takes a reaction back also removes its chip, so the focus needs another place.
    if (own?.people.length === 1) {
      smiley.current?.focus()
    }

    void react(message, emoji, !own)
  }

  return (
    <li className={classes.root}>
      <MarkedAvatar
        name={author.name}
        mark={isFirst ? (conversation.verdict ?? undefined) : undefined}
        isQuiet={isDeleted}
      />
      <div className={classes.body}>
        <span className={classes.heading}>
          <Body1Strong truncate wrap={false}>
            {nameOf(author)}
          </Body1Strong>
          <Quiet isSmall className={classes.age}>
            {ageOf(createdAt)}
            {isEdited && ", edited"}
          </Quiet>
          {!isDeleted && !isEditing && (
            <span className={classes.tools}>
              {isMine && <MessageMenu onEdit={() => setIsEditing(true)} onDelete={() => void deleteMessage(message)} />}
              <EmojiMenu label="Add a reaction" chosen={mine.map(({ emoji }) => emoji)} onPick={handleReact}>
                <Button
                  ref={smiley}
                  size="small"
                  appearance="subtle"
                  icon={<EmojiAdd20Regular />}
                  className={classes.tool}
                />
              </EmojiMenu>
            </span>
          )}
        </span>
        {isDeleted && <Quiet>This comment was deleted</Quiet>}
        {isEditing && (
          <div className={classes.editor}>
            <MessageEditor
              run={run}
              conversation={conversation}
              message={message}
              onSave={(change) => editMessage(message, change)}
              onClose={() => setIsEditing(false)}
            />
          </div>
        )}
        {!isDeleted && !isEditing && (
          <>
            <Body1 className={classes.text}>
              <MentionText text={text} mentions={mentions} run={run} />
            </Body1>
            {pictures.map(({ url, width, height, background }) => (
              <span key={url} className={classes.picture}>
                <img
                  src={url}
                  alt={`From ${author.name}`}
                  className={classes.image}
                  style={{ aspectRatio: `${width} / ${height}`, background }}
                />
              </span>
            ))}
            {reactions.length > 0 && (
              <span className={classes.reactions}>
                <Reactions reactions={reactions} onToggle={handleReact} />
              </span>
            )}
          </>
        )}
        {email && !isDeleted && (
          <Quiet isSmall className={classes.told}>
            {email}
          </Quiet>
        )}
      </div>
    </li>
  )
}
