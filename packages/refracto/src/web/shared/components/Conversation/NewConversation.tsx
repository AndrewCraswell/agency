import { Body1Strong, Button } from "@fluentui/react-components"
import { Dismiss20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { Change, CommentPlace, RunDetails } from "../../../../review/model.ts"
import { useStartConversationMutation } from "../../api/reviewApi.ts"
import { useMe } from "../../hooks/useMe.ts"
import { useNotify } from "../../hooks/useNotify.tsx"
import { useSend } from "../../hooks/useSend.ts"
import { CommentBox } from "../CommentBox/CommentBox.tsx"
import { EMPTY_COMMENT, toMessage } from "../CommentBox/commentDraft.ts"
import { Hint } from "../Hint/Hint.tsx"
import { describeEmail } from "./Conversation.utils.ts"
import { useNewConversationStyles } from "./NewConversation.styles.ts"

export interface NewConversationProps {
  run: RunDetails
  change: Change
  place: CommentPlace
  onClose: () => void
}

/** Starts a conversation about a spot on a picture. */
export function NewConversation({ run, change, place, onClose }: NewConversationProps) {
  const classes = useNewConversationStyles()
  const { me } = useMe()
  const notify = useNotify()
  const { status, send } = useSend()
  const [startConversation] = useStartConversationMutation()
  const [draft, setDraft] = useState(EMPTY_COMMENT)

  async function handleSend() {
    const message = toMessage(draft)
    const conversation = { place, isBlocking: draft.isBlocking, message }

    return send(async () => {
      const { isEmailed } = await startConversation({ runId: run.id, conversation }).unwrap()
      const email = isEmailed ? describeEmail(message, me?.id) : null
      notify({ title: "Comment added", body: email ?? undefined })
      onClose()
    })
  }

  return (
    <div className={classes.root}>
      <span className={classes.heading}>
        <Body1Strong as="h3" truncate wrap={false} className={classes.title}>
          {place.part ?? (place.area ? "Marked area" : "New comment")}
        </Body1Strong>
        <Hint label="Close (Esc)">
          <Button size="small" appearance="subtle" icon={<Dismiss20Regular />} onClick={onClose} />
        </Hint>
      </span>
      <CommentBox
        canBlock
        hasFocus
        label="Comment"
        placeholder="Say what you see, or type @ to mention someone"
        draft={draft}
        run={run}
        change={change}
        status={status}
        onChange={setDraft}
        onSend={handleSend}
        onLeave={onClose}
      />
    </div>
  )
}
