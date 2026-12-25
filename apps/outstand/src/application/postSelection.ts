import { requestReview, suggestedReviewChannels } from "../domain/approval.ts"
import { changeLabel } from "../domain/labels.ts"
import type { Post, Organization } from "../domain/model"
import { canTransition } from "../domain/posts.ts"

export type SelectionAction = { kind: "label"; name: string; remove: boolean } | { kind: "review" } | { kind: "delete" }

export function canRemoveDraft(w: Organization, post: Post) {
  return (
    post.status === "Draft" &&
    !post.delivery &&
    !w.metrics.some((m) => m.post === post.id) &&
    !w.conversations.some((c) => c.post === post.id)
  )
}

export function canRequestReview(w: Organization, p: Post, contributor: boolean) {
  const workflow = w.preferences[p.workspaceId + "Approval workflow"]

  if (workflow === "Off" || !canTransition(p, "Draft")) {
    return false
  }

  return !contributor || workflow !== "One step" || !suggestedReviewChannels(w, p).length
}

export function plannerSelection(w: Organization, posts: Post[], ids: string[], contributor: boolean) {
  const selected = new Set(ids)
  const eligible = posts.flatMap((post) => (canRequestReview(w, post, contributor) ? [post.id] : []))
  const visible = posts.filter((post) => selected.has(post.id))
  const count = eligible.filter((id) => selected.has(id)).length

  return { visible, eligible, all: count > 0 && count === eligible.length, some: count > 0 && count < eligible.length }
}

export function applySelection(w: Organization, ids: Set<string>, action: SelectionAction, contributor = false) {
  const selected = w.posts.filter((p) => ids.has(p.id))

  if (!ids.size || selected.length !== ids.size) {
    return false
  }

  switch (action.kind) {
    case "delete":
      if (contributor || !selected.every((p) => canRemoveDraft(w, p))) {
        return false
      }

      w.posts = w.posts.filter((p) => !ids.has(p.id))

      return true
    case "label":
      return changeLabel(selected, action.name, action.remove)
    case "review": {
      if (!selected.every((p) => canRequestReview(w, p, contributor))) {
        return false
      }

      const now = new Date()
      w.posts = w.posts.map((p) =>
        ids.has(p.id)
          ? requestReview(
              w,
              {
                ...p,
                clientReview: suggestedReviewChannels(w, p),
                reviewException: undefined,
                skipInternalReview: undefined
              },
              now,
              contributor
            )
          : p
      )

      return true
    }
  }
}

export function removePost(w: Organization, id: string) {
  w.posts = w.posts.filter((item) => item.id !== id)
  w.metrics = w.metrics.filter((m) => m.post !== id)

  for (const c of w.conversations) {
    if (c.post === id) {
      delete c.post
    }
  }
}
