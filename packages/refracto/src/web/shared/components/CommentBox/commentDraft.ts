import type { Mention, Picture } from "../../../../review/model.ts"
import type { NewMessage } from "../../../../review/source.ts"
import { keepMentioned } from "../MentionText/MentionText.utils.ts"

/** What someone is writing, before they send it. */
export interface CommentDraft {
  text: string
  /** Everyone who was picked, in the order of the text. Those whose names are gone from it come last. */
  mentions: readonly Mention[]
  pictures: readonly Picture[]
  isBlocking: boolean
}

export const EMPTY_COMMENT: CommentDraft = { text: "", mentions: [], pictures: [], isBlocking: false }

export function isEmptyComment({ text, pictures }: CommentDraft): boolean {
  return !text.trim() && pictures.length === 0
}

export function toMessage({ text, mentions, pictures }: CommentDraft): NewMessage {
  return { text: text.trim(), mentions: keepMentioned(text, mentions), pictures }
}
