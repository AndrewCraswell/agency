import { useRouter } from "@tanstack/react-router"
import type { Conversation, Message } from "../../../../review/model.ts"
import type { ConversationChange, MessageChange } from "../../../../review/source.ts"
import { useUpdateConversationMutation, useUpdateMessageMutation } from "../../api/reviewApi.ts"
import { useNotify } from "../../hooks/useNotify.tsx"
import { useSave } from "../../hooks/useSave.ts"
import { linkToConversation } from "./Conversation.utils.ts"

/** Everything people do with a conversation besides writing in it. */
export function useConversationActions(runId: string, conversation: Conversation) {
  const router = useRouter()
  const notify = useNotify()
  const save = useSave()
  const [updateConversation] = useUpdateConversationMutation()
  const [updateMessage] = useUpdateMessageMutation()
  const target = { runId, conversationId: conversation.id }

  const change = (next: ConversationChange) => updateConversation({ ...target, change: next }).unwrap()

  const changeMessage = ({ id }: Message, next: MessageChange) =>
    updateMessage({ ...target, messageId: id, change: next }).unwrap()

  const reopen = () => save("The comment wasn’t reopened", () => change({ isResolved: false }))

  return {
    reopen,
    async resolve(this: void) {
      const isSaved = await save("The comment wasn’t resolved", () => change({ isResolved: true }))

      if (isSaved) {
        notify({ title: "Resolved", onUndo: () => void reopen() })
      }

      return isSaved
    },
    setBlocking: (isBlocking: boolean) => save("The change wasn’t saved", () => change({ isBlocking })),
    async copyLink(this: void) {
      const { publicHref } = router.buildLocation(linkToConversation(runId, conversation))
      const link = new URL(publicHref, window.location.origin).href

      if (await save("The link wasn’t copied", () => navigator.clipboard.writeText(link))) {
        notify({ title: "Link copied" })
      }
    },
    react: (message: Message, emoji: string, isOn: boolean) =>
      save("Your reaction wasn’t saved", () => changeMessage(message, { reaction: { emoji, isOn } })),
    editMessage: changeMessage,
    async deleteMessage(this: void, message: Message) {
      const setDeleted = (isDeleted: boolean) => changeMessage(message, { isDeleted })

      if (await save("Your comment wasn’t deleted", () => setDeleted(true))) {
        notify({
          title: "Comment deleted",
          onUndo: () => void save("Your comment wasn’t restored", () => setDeleted(false))
        })
      }
    }
  }
}
