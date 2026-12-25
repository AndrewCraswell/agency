import { useOrganization } from "../context"
import { canOpen } from "../organization/access"

export function useActivity() {
  const { data, account, queries, now, edit, go, select } = useOrganization()
  const visible = new Set(queries.workspaces.map((c) => c.id))

  const entries = (data.audit ?? []).filter(
    (e) => (e.workspaceId ? visible.has(e.workspaceId) : !data.selected) && canOpen(e.target, account.session)
  )

  const posts = new Map(queries.posts.map((p) => [p.id, p]))
  const logged = new Set(entries.filter((e) => e.action === "Publishing").map((e) => e.post))
  const threads = new Map(queries.alerts.filter((a) => a.thread).map((a) => [a.id, a.thread]))

  function openThread(workspaceId: string, id: string) {
    if (data.selected !== workspaceId) {
      select(workspaceId)
    }

    go("08.01", { conversation: id })
  }

  return [
    ...entries.map((e) => {
      const post = e.post && posts.get(e.post)
      const thread = threads.get(e.id)
      const action = thread ? "Open inbox" : "View " + e.action.toLowerCase()

      return {
        id: e.id,
        workspaceId: e.workspaceId,
        type: e.action,
        time: new Date(e.at),
        title: e.actor + " " + e.detail,
        action: post ? "View post" : action,
        visit: () => {
          if (thread) {
            openThread(e.workspaceId, thread)

            return
          }

          if (e.workspaceId && data.selected !== e.workspaceId) {
            select(e.workspaceId)
          }

          if (post) {
            edit(post, e.target)
          } else {
            go(e.target)
          }
        }
      }
    }),
    ...queries.conversations
      .filter((c) => c.receivedAt && canOpen("08.01", account.session))
      .map((c) => ({
        id: c.id,
        workspaceId: c.workspaceId,
        type: "Inbox",
        time: new Date(c.receivedAt ?? ""),
        title: c.name + ": " + c.body,
        action: "Open inbox",
        visit: () => openThread(c.workspaceId, c.id)
      })),
    ...queries.posts
      .filter(
        (p) =>
          p.status === "Published" &&
          p.date &&
          Date.parse(p.date) <= now.getTime() &&
          !logged.has(p.id) &&
          canOpen("02.09", account.session)
      )
      .map((p) => ({
        id: p.id,
        workspaceId: p.workspaceId,
        type: "Publishing",
        time: new Date(p.date),
        title: p.title + " went live",
        action: "View post",
        visit: () => edit(p, "02.09")
      }))
  ].sort((a, b) => b.time.getTime() - a.time.getTime())
}
