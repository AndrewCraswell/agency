import type { Conversation, Message, Person, Verdict } from "../src/review/model.ts"
import type { NewMessage, ReviewSource } from "../src/review/source.ts"

/** Nothing is really deleted, so that people can undo it. */
export interface DemoConversation extends Conversation {
  runId: string
}

type ConversationActions = Pick<
  ReviewSource,
  "addMessage" | "listConversations" | "startConversation" | "updateConversation" | "updateMessage"
>

export interface DemoConversations extends ConversationActions {
  /** Starts a conversation with the note that came with a review. */
  addReviewNote: (runId: string, verdict: Verdict, note: NewMessage) => void
  find: (id: string) => Conversation | undefined
}

/** What people say about the demo's runs. `now` gives the time in the demo. */
export function createDemoConversations(
  start: readonly DemoConversation[],
  me: Person,
  now: () => string
): DemoConversations {
  let conversations = [...start]

  const write = ({ text, mentions, pictures }: NewMessage): Message => ({
    id: crypto.randomUUID(),
    author: me,
    createdAt: now(),
    text,
    mentions,
    pictures,
    reactions: [],
    isEdited: false,
    isDeleted: false,
    isNew: false,
    isEmailed: mentions.length > 0
  })

  function begin(runId: string, conversation: Pick<Conversation, "isBlocking" | "place" | "verdict">, first: Message) {
    const id = crypto.randomUUID()
    conversations = [
      {
        ...conversation,
        runId,
        id,
        messages: [first],
        isUnread: false,
        isPartMissing: false,
        oldPicture: null,
        resolved: null
      },
      ...conversations
    ]

    return id
  }

  function change(id: string, apply: (conversation: DemoConversation) => DemoConversation) {
    if (!conversations.some((conversation) => conversation.id === id)) {
      throw new Error("This conversation doesn’t exist.")
    }

    conversations = conversations.map((conversation) => (conversation.id === id ? apply(conversation) : conversation))
  }

  return {
    find: (id) => conversations.filter(hasMessages).find((conversation) => conversation.id === id),
    addReviewNote(runId, verdict, note) {
      begin(runId, { place: null, isBlocking: false, verdict }, write(note))
    },
    listConversations: async (runId) =>
      conversations.filter((conversation) => conversation.runId === runId && hasMessages(conversation)).map(describe),
    async startConversation(runId, { place, isBlocking, message }) {
      const written = write(message)

      return {
        conversationId: begin(runId, { place, isBlocking, verdict: null }, written),
        isEmailed: written.isEmailed
      }
    },
    async updateConversation(_, id, { isResolved, isBlocking, isUnread, place }) {
      change(id, (conversation) => ({
        ...conversation,
        isBlocking: isBlocking ?? conversation.isBlocking,
        isUnread: isUnread ?? conversation.isUnread,
        messages:
          isUnread === false
            ? conversation.messages.map((message) => ({ ...message, isNew: false }))
            : conversation.messages,
        resolved: resolve(isResolved, conversation),
        place: place ?? conversation.place,
        isPartMissing: conversation.isPartMissing && !place,
        oldPicture: place ? null : conversation.oldPicture
      }))
    },
    async addMessage(_, id, message) {
      change(id, (conversation) => ({
        ...conversation,
        resolved: null,
        messages: [...conversation.messages, write(message)]
      }))
    },
    async updateMessage(_, id, messageId, { text, mentions, isDeleted, reaction }) {
      const messages = conversations.find((conversation) => conversation.id === id)?.messages
      const hasPicture = messages?.some((message) => message.id === messageId && message.pictures.length > 0)

      if (text === "" && !hasPicture) {
        throw new Error("Write something, or delete the comment.")
      }

      change(id, (conversation) => ({
        ...conversation,
        messages: conversation.messages.map((message) =>
          message.id === messageId
            ? {
                ...message,
                text: text ?? message.text,
                mentions: mentions ?? message.mentions,
                isEdited: message.isEdited || text !== undefined,
                isDeleted: isDeleted ?? message.isDeleted,
                reactions: reaction ? react(message, reaction.emoji, reaction.isOn, me) : message.reactions
              }
            : message
        )
      }))
    }
  }

  function resolve(isResolved: boolean | undefined, { resolved }: DemoConversation) {
    if (isResolved === undefined) {
      return resolved
    }

    return isResolved ? { by: me, resolvedAt: now() } : null
  }
}

function hasMessages({ messages }: Conversation): boolean {
  return messages.some(({ isDeleted }) => !isDeleted)
}

/** A deleted message only keeps its place while there is an answer below it. */
function describe({ runId: _, ...conversation }: DemoConversation): Conversation {
  const last = conversation.messages.findLastIndex(({ isDeleted }) => !isDeleted)

  return {
    ...conversation,
    messages: conversation.messages
      .slice(0, last + 1)
      .map((message) =>
        message.isDeleted ? { ...message, text: "", mentions: [], pictures: [], reactions: [] } : message
      )
  }
}

function react({ reactions }: Message, emoji: string, isOn: boolean, me: Person): Message["reactions"] {
  const known = reactions.some((reaction) => reaction.emoji === emoji)
  const all = known ? reactions : [...reactions, { emoji, people: [] }]

  return all
    .map((reaction) => {
      const others = reaction.people.filter(({ id }) => id !== me.id)

      return reaction.emoji === emoji ? { emoji, people: isOn ? [...others, me] : others } : reaction
    })
    .filter(({ people }) => people.length > 0)
}
