import { useEffect } from "react"
import type { Conversation } from "../../../../review/model.ts"
import { useUpdateConversationMutation } from "../../api/reviewApi.ts"

/** Opening a conversation counts as reading it. */
export function useMarkAsRead(runId: string, { id, isUnread }: Conversation) {
  const [updateConversation] = useUpdateConversationMutation()

  useEffect(() => {
    if (isUnread) {
      // If this fails, the conversation only stays marked as new, so nobody has to hear about it.
      void updateConversation({ runId, conversationId: id, change: { isUnread: false } })
    }
  }, [runId, id, isUnread, updateConversation])
}
