import type { Box, Change, RunDetails, Shot } from "../../../../../../review/model.ts"
import {
  useAddCommentMutation,
  useResolveCommentMutation,
  useSetAreaIgnoredMutation
} from "../../../../../shared/api/reviewApi.ts"
import type { StageComments } from "../../../../../shared/components/Stage/Stage.types.ts"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"

/** What people can leave on a picture: comments, and areas for later runs to ignore. */
export function useShotNotes(run: RunDetails, change: Change, shot: Shot | null) {
  const attempt = useAttempt()
  const notify = useNotify()
  const [addComment] = useAddCommentMutation()
  const [resolveComment] = useResolveCommentMutation()
  const [setAreaIgnored] = useSetAreaIgnoredMutation()

  if (!shot) {
    return {}
  }

  const target = { changeId: change.id, shotId: shot.id }
  const comments: StageComments = {
    list: run.comments.filter(({ changeId, shotId }) => changeId === change.id && shotId === shot.id),
    onAdd: ({ x, y }, text) =>
      attempt(() => addComment({ runId: run.id, comment: { ...target, x, y, text } }).unwrap()),
    onResolve: (commentId) => void attempt(() => resolveComment({ runId: run.id, commentId }).unwrap())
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

  return { comments, onIgnoreArea }
}
