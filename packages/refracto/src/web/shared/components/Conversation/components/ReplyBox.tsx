import { useState } from "react"
import type { Change, Conversation, RunDetails } from "../../../../../review/model.ts"
import { useAddMessageMutation } from "../../../api/reviewApi.ts"
import { useSend } from "../../../hooks/useSend.ts"
import { CommentBox } from "../../CommentBox/CommentBox.tsx"
import { EMPTY_COMMENT, toMessage } from "../../CommentBox/commentDraft.ts"

export interface ReplyBoxProps {
  run: RunDetails
  conversation: Conversation
  change?: Change
}

export function ReplyBox({ run, conversation, change }: ReplyBoxProps) {
  const { status, send } = useSend()
  const [addMessage] = useAddMessageMutation()
  const [draft, setDraft] = useState(EMPTY_COMMENT)
  const label = conversation.resolved ? "Reply and reopen" : "Reply"

  async function handleSend() {
    const message = toMessage(draft)
    const isSent = await send(() => addMessage({ runId: run.id, conversationId: conversation.id, message }).unwrap())

    if (isSent) {
      setDraft(EMPTY_COMMENT)
    }

    return isSent
  }

  return (
    <CommentBox
      isCalm
      label={label}
      placeholder={label}
      draft={draft}
      run={run}
      conversation={conversation}
      change={change}
      status={status}
      onChange={setDraft}
      onSend={handleSend}
    />
  )
}
