import { useOrganization } from "../context"
import { priorities, type AttentionItem } from "./priorities"

export function usePriorities(workspaceId?: string) {
  const { data, now, account, select, go, edit, reveal } = useOrganization()
  const items = priorities(data, now, account.session, workspaceId)

  function visit(item: AttentionItem) {
    if (data.selected !== item.workspaceId) {
      select(item.workspaceId)
    }

    if (item.post) {
      edit(item.post, item.destination)
    } else if (item.account) {
      reveal(item.destination, item.account)
    } else {
      go(item.destination, item.thread ? { conversation: item.thread } : null)
    }
  }

  return { items, visit }
}
