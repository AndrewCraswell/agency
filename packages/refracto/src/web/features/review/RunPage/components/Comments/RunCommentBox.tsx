import { useState } from "react"
import type { RunDetails } from "../../../../../../review/model.ts"
import { useStartConversationMutation } from "../../../../../shared/api/reviewApi.ts"
import { CommentBox } from "../../../../../shared/components/CommentBox/CommentBox.tsx"
import { EMPTY_COMMENT, toMessage } from "../../../../../shared/components/CommentBox/commentDraft.ts"
import { useSend } from "../../../../../shared/hooks/useSend.ts"
import { useRunCommentBoxStyles } from "./RunCommentBox.styles.ts"

export interface RunCommentBoxProps {
  run: RunDetails
  /** Gets the ID of the new conversation. */
  onSent: (id: string) => void
}

const LABEL = "Comment on the whole run"

export function RunCommentBox({ run, onSent }: RunCommentBoxProps) {
  const classes = useRunCommentBoxStyles()
  const { status, send } = useSend()
  const [startConversation] = useStartConversationMutation()
  const [draft, setDraft] = useState(EMPTY_COMMENT)

  const handleSend = () =>
    send(async () => {
      const conversation = { place: null, isBlocking: draft.isBlocking, message: toMessage(draft) }
      const { conversationId } = await startConversation({ runId: run.id, conversation }).unwrap()
      setDraft(EMPTY_COMMENT)
      onSent(conversationId)
    })

  return (
    <div className={classes.root}>
      <CommentBox
        isCalm
        canBlock
        label={LABEL}
        placeholder={LABEL}
        draft={draft}
        run={run}
        status={status}
        onChange={setDraft}
        onSend={handleSend}
      />
    </div>
  )
}
