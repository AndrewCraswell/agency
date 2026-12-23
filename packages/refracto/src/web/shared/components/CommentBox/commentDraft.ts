import type { Mention, Person, Picture } from "../../../../review/model.ts"
import type { NewMessage } from "../../../../review/source.ts"
import { keepMentioned } from "../MentionText/MentionText.utils.ts"

/** Someone who was mentioned, and can't open the project yet. */
export interface Guest extends Person {
  /** Whether they get an invite once the comment is sent. */
  isInvited: boolean
}

/** What someone is writing, before they send it. */
export interface CommentDraft {
  text: string
  /** Everyone who was picked, in the order of the text. Those whose names are gone from it come last. */
  mentions: readonly Mention[]
  /** Everyone who was picked and has no access, even if their name is gone from the text. */
  guests: readonly Guest[]
  pictures: readonly Picture[]
  isBlocking: boolean
}

export const EMPTY_COMMENT: CommentDraft = {
  text: "",
  mentions: [],
  guests: [],
  pictures: [],
  isBlocking: false
}

export function isEmptyComment({ text, pictures }: CommentDraft): boolean {
  return !text.trim() && pictures.length === 0
}

export function toMessage({ text, mentions, pictures }: CommentDraft): NewMessage {
  return { text: text.trim(), mentions: keepMentioned(text, mentions), pictures }
}

export function addGuest(guests: readonly Guest[], { id, name, email }: Person): readonly Guest[] {
  return guests.some((guest) => guest.id === id) ? guests : [...guests, { id, name, email, isInvited: false }]
}

/** Invites some of the guests, or takes that back. */
export function setInvited(guests: readonly Guest[], some: readonly Guest[], isInvited: boolean): readonly Guest[] {
  return guests.map((guest) => (some.some(({ id }) => id === guest.id) ? { ...guest, isInvited } : guest))
}

/** The guests whose names are still in the text. */
export function findGuests({ text, mentions, guests }: Pick<CommentDraft, "guests" | "mentions" | "text">): Guest[] {
  const mentioned = keepMentioned(text, mentions)

  return guests.filter(({ id }) => mentioned.some((mention) => mention.id === id))
}
