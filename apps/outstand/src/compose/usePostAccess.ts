import { useOrganization } from "../context"
import type { Identity } from "../domain/identity"
import type { Post } from "../domain/model"

export function canEditPost(session: Identity | undefined, status: Post["status"]) {
  return session?.access === "Contributor"
    ? status === "Draft" || status === "Changes requested"
    : session?.role !== "Member" || status !== "Published"
}

export function usePostAccess() {
  const { account, draft, data } = useOrganization()
  const contributor = account.session?.access === "Contributor"
  const original = data.posts.find((p) => p.id === draft.id)
  const status = original?.status ?? draft.status

  const editable = canEditPost(account.session, status)

  return { contributor, editable, original, afterSubmission: contributor ? "02.01" : "07.02" }
}

export function useDraftStatus() {
  const { recovery, status } = useOrganization()
  const { original, contributor, afterSubmission } = usePostAccess()
  const clean = status === "Saved" && !!original && !recovery

  return { clean, contributor, afterSubmission, recovery }
}
