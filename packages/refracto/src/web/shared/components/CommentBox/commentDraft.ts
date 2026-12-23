import type { Mention, Picture } from "../../../../review/model.ts"
import type { NewMessage } from "../../../../review/source.ts"
import { keepMentioned } from "../MentionText/MentionText.utils.ts"

/** What someone is writing, before they send it. */
export interface CommentDraft {
  text: string
  /** Everyone who was picked, even if their name is gone from the text by now. */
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
