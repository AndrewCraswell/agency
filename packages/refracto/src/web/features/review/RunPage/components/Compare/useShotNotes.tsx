import { useState } from "react"
import type { Box, Change, RunDetails, Shot } from "../../../../../../review/model.ts"
import {
  useGetConversationsQuery,
  useSetAreaIgnoredMutation,
  useUpdateConversationMutation
} from "../../../../../shared/api/reviewApi.ts"
import { ConversationCard } from "../../../../../shared/components/Conversation/ConversationCard.tsx"
import { NewConversation } from "../../../../../shared/components/Conversation/NewConversation.tsx"
import type { StageComments } from "../../../../../shared/components/Stage/Stage.types.ts"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import type { CommentsPanel } from "../../../useCommentsPanel.ts"

export interface ShotNotesOptions {
  run: RunDetails
  change: Change
  shot: Shot | null
  panel: CommentsPanel
}

/** What people can leave on a picture: comments, and areas for later runs to ignore. */
export function useShotNotes({ run, change, shot, panel }: ShotNotesOptions) {
  const attempt = useAttempt()
  const save = useSave()
  const notify = useNotify()
  const { me } = useMe()
  const { data: conversations = [] } = useGetConversationsQuery(run.id)
  const [updateConversation] = useUpdateConversationMutation()
  const [setAreaIgnored] = useSetAreaIgnoredMutation()
  const [movingId, setMovingId] = useState<string | null>(null)

  if (!shot) {
    return {}
  }

  const target = { changeId: change.id, shotId: shot.id }
  const list = conversations.filter(
    ({ id, place, resolved }) =>
      place?.changeId === change.id && place.shotId === shot.id && (!resolved || id === panel.openId)
  )

  function startMoving(id: string) {
    setMovingId(id)

    // Its new place is on the picture, so nothing may lie over that.
    if (!panel.isOpen || panel.isCovering) {
      panel.close()
    }
  }

  const comments: StageComments = {
    list,
    parts: shot.parts,
    writer: me?.name ?? "",
    openId: panel.openId,
    isBeside: panel.isOpen,
    isMoving: list.some(({ id }) => id === movingId),
    onOpen: panel.choose,
    onMove(place) {
      setMovingId(null)

      if (place && movingId) {
        void save("The pin wasn’t moved", () =>
          updateConversation({
            runId: run.id,
            conversationId: movingId,
            change: { place: { ...target, ...place } }
          }).unwrap()
        )
      }
    },
    renderConversation(id, onClose) {
      const conversation = list.find((candidate) => candidate.id === id)

      return (
        conversation && (
          <ConversationCard
            key={id}
            run={run}
            conversation={conversation}
            change={change}
            onMove={() => startMoving(id)}
            onClose={onClose}
          />
        )
      )
    },
    renderNew: (place, onClose) => (
      <NewConversation run={run} change={change} place={{ ...target, ...place }} onClose={onClose} />
    )
  }

  async function onIgnoreArea(area: Box) {
    const setIgnored = (isIgnored: boolean) =>
      attempt(() => setAreaIgnored({ runId: run.id, choice: { ...target, area, isIgnored } }).unwrap())

    if (await setIgnored(true)) {
      notify({
        title: "Area ignored",
        body: "Later runs won’t compare this part.",
        onUndo: () => void setIgnored(false)
      })
    }
  }

  return { comments, onIgnoreArea, startMoving }
}
