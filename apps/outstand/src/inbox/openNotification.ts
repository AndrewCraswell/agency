import type { Organization } from "../domain/model"

export function readNotification(organization: Organization, id: string) {
  const row = organization.alerts.find((a) => a.id === id)

  if (!row) {
    return false
  }

  row.read = true
  organization.selected = row.workspaceId

  if (row.thread) {
    organization.preferences.selectedConversation = row.thread
  }

  return true
}
