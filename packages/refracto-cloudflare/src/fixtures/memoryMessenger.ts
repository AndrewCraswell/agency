import type { KeptMessage, MessagePage, Messenger } from "../messenger.ts"

/** Keeps messages for one test. A page has two of them. */
export function memoryMessenger(): Messenger {
  const boxes = new Map<string, KeptMessage[]>()
  const boxOf = (personId: string) => boxes.get(personId) ?? []
  let sent = 0

  return {
    async send(personIds, message) {
      sent += 1

      const kept = {
        ...message,
        id: `message-${sent}`,
        createdAt: new Date(sent * 60_000).toISOString(),
        isUnread: true
      }

      personIds.forEach((id) => boxes.set(id, [kept, ...boxOf(id)]))
    },
    list: async (personId, after) => readPage(boxOf(personId), after),
    listUnread: async (personId, after) =>
      readPage(
        boxOf(personId).filter(({ isUnread }) => isUnread),
        after
      ),
    async markRead(personId, id) {
      const box = boxOf(personId).map((kept) => (id === null || kept.id === id ? { ...kept, isUnread: false } : kept))
      boxes.set(personId, box)
    }
  }
}

function readPage(box: readonly KeptMessage[], after: string | null): MessagePage {
  const start = box.findIndex(({ id }) => id === after) + 1
  const messages = box.slice(start, start + 2)

  return { messages, next: start + 2 < box.length ? messages.at(-1)!.id : null }
}
