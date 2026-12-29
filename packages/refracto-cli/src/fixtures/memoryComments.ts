import { DecisionRefusedError } from "@better-apps/refracto/decisionRefused"
import type { CommentStore, DiscussedRun } from "@better-apps/refracto/review/commentStore"
import type { Conversation, Message, Person } from "@better-apps/refracto/review/model"
import type { NewMessage } from "@better-apps/refracto/review/source"

interface MemoryComments extends CommentStore {
  /** Writes something as another person. */
  say(this: void, person: Person, text: string, change?: Partial<Conversation>): string
}

/** Keeps comments the way the dashboard does, for one test. Every message is a minute newer than the one before. */
export function memoryComments(me: Person, start: Date): MemoryComments {
  const conversations = new Map<string, Conversation>()
  let made = 0

  function write(author: Person, { text, mentions, pictures }: NewMessage): Message {
    made += 1

    return {
      id: `message-${made}`,
      author,
      createdAt: new Date(start.getTime() + made * 60_000).toISOString(),
      text,
      mentions,
      pictures,
      reactions: [],
      isEdited: false,
      isDeleted: false,
      isNew: author.id !== me.id,
      isEmailed: false
    }
  }

  function add(message: Message, change: Partial<Conversation>): string {
    const id = `comment-${conversations.size + 1}`

    conversations.set(id, {
      id,
      place: null,
      messages: [message],
      isUnread: message.isNew,
      isBlocking: false,
      isPartMissing: false,
      oldPicture: null,
      resolved: null,
      verdict: null,
      ...change
    })

    return id
  }

  function find(id: string): Conversation {
    const found = conversations.get(id)

    if (!found) {
      throw new DecisionRefusedError("This comment is gone. Load the page again.")
    }

    return found
  }

  /** Like the hosted dashboard: a deleted message only keeps its place while there is an answer below it. */
  function toShown(conversation: Conversation): Conversation[] {
    const { messages } = conversation
    const shown = messages.slice(0, messages.findLastIndex(({ isDeleted }) => !isDeleted) + 1)

    return shown.length > 0 ? [{ ...conversation, messages: shown }] : []
  }

  return {
    list: async ({ notes }: DiscussedRun) => [...notes, ...Array.from(conversations.values()).flatMap(toShown)],
    start: async (_run, { place, isBlocking, message }) => add(write(me, message), { place, isBlocking }),
    async update(_run, id, { isResolved, place, ...change }) {
      const found = find(id)
      const resolved = isResolved ? { by: me, resolvedAt: start.toISOString() } : null

      conversations.set(id, {
        ...found,
        ...change,
        place: place ?? found.place,
        resolved: isResolved === undefined ? found.resolved : resolved
      })
    },
    async addMessage(_run, id, message) {
      const found = find(id)
      conversations.set(id, { ...found, resolved: null, messages: [...found.messages, write(me, message)] })
    },
    async updateMessage(_run, id, messageId, { reaction, text, ...change }) {
      const found = find(id)

      conversations.set(id, {
        ...found,
        messages: found.messages.map((message) => {
          if (message.id !== messageId) {
            return message
          }

          if (message.author.id !== me.id && !reaction) {
            throw new DecisionRefusedError("Only the person who wrote a comment can change it.")
          }

          return {
            ...message,
            ...change,
            text: text ?? message.text,
            isEdited: message.isEdited || text !== undefined,
            reactions: reaction?.isOn ? [{ emoji: reaction.emoji, people: [me] }] : []
          }
        })
      })
    },
    say: (person, text, change = {}) => add(write(person, { text, mentions: [], pictures: [] }), change)
  }
}
