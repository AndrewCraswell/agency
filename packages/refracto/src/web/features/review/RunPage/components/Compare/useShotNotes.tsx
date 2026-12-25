import { useState } from "react"
import type { Change, RunDetails, Shot } from "../../../../../../review/model.ts"
import { useGetConversationsQuery, useUpdateConversationMutation } from "../../../../../shared/api/reviewApi.ts"
import { NewConversation } from "../../../../../shared/components/Conversation/NewConversation.tsx"
import type { StageComments } from "../../../../../shared/components/Stage/Stage.types.ts"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import type { CommentsPanel } from "../../../useCommentsPanel.ts"

export interface ShotNotesOptions {
  run: RunDetails
  change: Change
  shot: Shot
  panel: CommentsPanel
}

/** The comments on a picture, and what people can do with them. */
export function useShotNotes({ run, change, shot, panel }: ShotNotesOptions) {
  const save = useSave()
  const { me } = useMe()
  const { data: conversations = [] } = useGetConversationsQuery(run.id)
  const [updateConversation] = useUpdateConversationMutation()
  const [movingId, setMovingId] = useState<string | null>(null)

  const target = { changeId: change.id, shotId: shot.id }

  const list = conversations.filter(
    ({ id, place, resolved }) =>
      place?.changeId === change.id && place.shotId === shot.id && (!resolved || id === panel.openId)
  )

  function startMoving(id: string) {
    setMovingId(id)

    // Its new place is on the picture, so nothing may lie over that.
    if (panel.isCovering) {
      panel.close()
    }
  }

  const comments: StageComments = {
    list,
    parts: shot.parts,
    writer: me?.name ?? "",
    openId: panel.openId,
    isMoving: list.some(({ id }) => id === movingId),
    onOpen: panel.show,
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
    renderNew: (place, onClose) => (
      <NewConversation run={run} change={change} place={{ ...target, ...place }} onClose={onClose} />
    )
  }

  return { comments, startMoving }
}
