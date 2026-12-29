import type { Notice } from "@better-apps/refracto/review/model"

/** What a messenger keeps about something that happened. Nobody's words are in it, and nobody's address. */
export interface Message {
  kind: Notice["kind"]
  by: { id: string; name: string }
  projectId: string
  run: Notice["run"]
  about: string
  /** Null for a request to review. */
  commentId: string | null
}

export interface KeptMessage extends Message {
  id: string
  createdAt: string
  isUnread: boolean
}

export interface MessagePage {
  messages: readonly KeptMessage[]
  /** Asks for the older ones. Null at the end. */
  next: string | null
}

/** Brings messages to people, and keeps them. It knows people only by their account. */
export interface Messenger {
  send(this: void, personIds: readonly string[], message: Message): Promise<void>
  /** The newest first. `after` is the `next` of the page before. */
  list(this: void, personId: string, after: string | null): Promise<MessagePage>
  /** The same, with only what they haven't read. Its pages are longer. */
  listUnread(this: void, personId: string, after: string | null): Promise<MessagePage>
  /** Marks one as read, or all of them. */
  markRead(this: void, personId: string, id: string | null): Promise<void>
}
