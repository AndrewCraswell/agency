import type { Organization } from "../domain/model"

type Settings = { name?: string; workspace?: { id: string; company: string; url: string }; workflow?: string }

export function saveSettings(w: Organization, changes: Record<string, string>, settings: Settings = {}) {
  const { name, workspace, workflow } = settings

  if (name !== undefined) {
    w.displayName = name.trim()
  }

  if (workspace) {
    const record = w.workspaces.find((c) => c.id === workspace.id)

    if (record) {
      record.name = workspace.company.trim()
      record.site = workspace.url.trim()
    }
  }

  if (workflow) {
    w.preferences[workflow] ??= "In order"
  }

  Object.assign(w.preferences, changes)
}

export function invitationDraft(
  w: Organization,
  { email, role, choices, access }: { email: string; role: string; choices: Record<string, string>; access: string[] }
) {
  w.preferences.invite = email
  w.preferences.inviteRole = role

  for (const c of w.workspaces) {
    w.preferences["invite-access-" + c.id] = choices[c.id] || "No access"
  }

  w.preferences.inviteAccess = access.join(", ")
}

export function recordFeedback(w: Organization, summary: string, category: string, contact: boolean) {
  w.preferences.feedback = summary
  w.preferences.feedbackType = category
  w.preferences.feedbackContact = contact ? "yes" : "no"
}

export type SelectionArea = "approvals" | "inbox" | "planner"

export function selectWorkspace(w: Organization, id: string, area?: SelectionArea) {
  if (id && !w.workspaces.some((c) => c.id === id)) {
    return false
  }

  w.selected = id

  if (area === "planner" && id) {
    delete w.preferences.plannerScope
  } else if (area) {
    w.preferences[area + "Scope"] = id ? "workspace" : "all"
  }

  return true
}
