import { approveBatch, readyForApproval } from "../application/postTransitions"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { BatchSelection } from "./BatchSelection"

export function BatchReview() {
  const { account, queries, change, flush, go, status } = useOrganization()

  if (account.session?.access === "Contributor") {
    return null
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
