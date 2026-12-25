import type { Organization, Workspace, Post } from "../domain/model"
import { createPost, localDate, monday, plusDays } from "../domain/posts.ts"

export function suggestions(w: Organization, workspace: Workspace, now: Date) {
  const source = w.preferences["source-" + workspace.id] || ""

  const lines = [
    ...new Set(
      source
        .split(/\n+|(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 25 && !s.includes("http"))
    )
  ]

  const existing = w.posts.filter((p) => p.workspaceId === workspace.id && p.status !== "Draft")

  const examples = [
    existing.find((p) => p.format === "Social" && p.asset),
    existing.find((p) => p.format === "Text"),
    existing.find((p) => p.format === "Social" && p.asset && p.status === "Published"),
    w.posts.find((p) => p.workspaceId === workspace.id && p.format === "Article" && p.body.trim()),
    ...existing
  ]

  const samples = [...new Set(examples.filter((p) => !!p))]
  const available = lines.length + samples.length
  const count = Math.min(workspace.goal, 4, available)
  const offset = Number(w.preferences["ideas-" + workspace.id]) || 0
  const start = plusDays(monday(now), 7)

  return Array.from({ length: count }, (_, i) => {
    const index = (i + offset) % available
    const original = samples[index - lines.length]
    const text = original?.body ?? lines[index]
    const post = createPost(original?.format ?? "Text", workspace.id, original?.title ?? text.slice(0, 70), text)
    const key = "idea-" + workspace.id + "-" + (original?.id ?? index)
    post.id = key

    if (original) {
      post.asset = original.asset
      post.alt = original.alt
      post.channels = original.channels
      post.gallery = original.gallery
    }

    post.body = w.preferences[key] ?? text
    post.date =
      w.preferences[key + "-date"] ||
      localDate(plusDays(start, Math.round((i * 6) / Math.max(1, count - 1)))) + "T09:00"

    return { post, source: text, origin: original?.title ?? workspace.site, available }
  })
}

export function privateDraft(post: Post): Post {
  return { ...post, id: crypto.randomUUID(), status: "Draft" }
}

export function saveFirstWeek(w: Organization, workspaceId: string, posts: Post[]) {
  const batch = posts.map(privateDraft)

  if (!batch.length || batch.some((post) => post.workspaceId !== workspaceId)) {
    return false
  }

  w.posts.unshift(...batch)
  w.preferences["first-week-" + workspaceId] = batch.map((p) => p.id).join(",")

  return true
}

export function editSuggestion(w: Organization, id: string, summary: string, date: string) {
  w.preferences[id] = summary
  w.preferences[id + "-date"] = date
}
