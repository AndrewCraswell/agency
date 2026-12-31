import { approveBatch, readyForApproval } from "../application/postTransitions"
import { workspaceChannels, workspaceQueue } from "../application/reviewQueue"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { BatchSelection } from "./BatchSelection"

export function BatchReview({ clientPreview }: { clientPreview: boolean }) {
  const { account, queries, draft, change, flush, go, status } = useOrganization()

  if (account.session?.access === "Contributor") {
    return null
  }

  if (clientPreview) {
    const queue = workspaceQueue(queries.posts, draft.workspaceId).map((post) => ({
      ...post,
      channels: workspaceChannels(post)
    }))

    return <BatchSelection queue={queue} busy={false} canApprove={(p) => !!p.channels.length} />
  }

  async function handleApproval(selected: Post[]) {
    const success = change((w) => approveBatch(w, selected, new Date(), account.session), "Approved reviewed drafts")

    if (success && (await flush())) {
      go("07.01")
    }
  }

  return (
    <BatchSelection
      queue={queries.approvals("In review")}
      canApprove={readyForApproval}
      onApprove={handleApproval}
      busy={status === "Saving…"}
    />
  )
}
