import { useState } from "react"
import type { Conversation, Message, RunDetails } from "../../../../../review/model.ts"
import type { MessageChange } from "../../../../../review/source.ts"
import { useSend } from "../../../hooks/useSend.ts"
import { CommentBox } from "../../CommentBox/CommentBox.tsx"
import { EMPTY_COMMENT, toMessage, type CommentDraft } from "../../CommentBox/commentDraft.ts"

export interface MessageEditorProps {
  run: RunDetails
  conversation: Conversation
  message: Message
  onSave: (change: MessageChange) => Promise<unknown>
  onClose: () => void
}

/** Lets people correct what they said. */
export function MessageEditor({ run, conversation, message, onSave, onClose }: MessageEditorProps) {
  const { status, send } = useSend()
  const [draft, setDraft] = useState<CommentDraft>({
    ...EMPTY_COMMENT,
    text: message.text,
    mentions: message.mentions
  })

  async function handleSend() {
    const { text, mentions } = toMessage(draft)
    const isSaved = await send(() => onSave({ text, mentions }))

    if (isSaved) {
      onClose()
    }

    return isSaved
  }

  return (
    <CommentBox
      hasFocus
      kind="edit"
      canBeEmpty={message.pictures.length > 0}
      label="Edit your comment"
      draft={draft}
      run={run}
      conversation={conversation}
      status={status}
      onChange={setDraft}
      onSend={handleSend}
      onLeave={onClose}
    />
  )
}
