import type { Workspace, Post, Organization } from "../domain/model"

type Note = NonNullable<Workspace["calendarNotes"]>[number]

export function saveDayNote(w: Organization, id: string, note: Note) {
  const workspace = w.workspaces.find((c) => c.id === id)

  if (!workspace || !note.title.trim()) {
    return false
  }

  workspace.calendarNotes = [
    ...(workspace.calendarNotes ?? []).filter((item) => item.id !== note.id),
    { ...note, title: note.title.trim() }
  ]
  delete w.preferences.editNote

  return true
}

export function addIdeas(w: Organization, id: string, posts: Post[]) {
  if (
    !posts.length ||
    posts.some((p) => p.workspaceId !== id || p.status !== "Draft") ||
    !w.workspaces.some((c) => c.id === id)
  ) {
    return false
  }

  w.posts.unshift(...posts)
  w.selected = id

  return true
}

export function updateGoals(
  w: Organization,
  id: string,
  weekly: number,
  monthly: Workspace["monthlyGoal"],
  rows: Workspace["commitments"]
) {
  const item = w.workspaces.find((v) => v.id === id)

  if (item) {
    item.goal = weekly
    item.monthlyGoal = monthly
    item.commitments = rows
  }
}

export function setBudget(
  w: Organization,
  key: string,
  { amount, duration, audience, platform }: { amount: string; duration: string; audience: string; platform: string }
) {
  w.preferences[key] = amount
  w.preferences[key + "-days"] = duration
  w.preferences[key + "-audience"] = audience
  w.preferences[key + "-platform"] = platform
}
