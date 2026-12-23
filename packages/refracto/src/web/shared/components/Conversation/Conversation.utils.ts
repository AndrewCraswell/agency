import { plural } from "../../../../plural.ts"
import type { Conversation, Message } from "../../../../review/model.ts"
import { firstNameOf } from "../../names.ts"

/** What a conversation is about: a part of the story, the whole run, or what someone said with their review. */
export function headingOf({ verdict, place }: Conversation): string {
  if (verdict) {
    return verdict === "rejected" ? "Asked for changes" : "Approved with a note"
  }

  return place ? (place.part ?? "Comment") : "Whole run"
}

/** Says how many replies there are, or nothing when there are none. */
export function describeReplies({ messages }: Conversation): string {
  return messages.length > 1 ? plural(messages.length - 1, "reply", "replies") : ""
}

export function isHoldingUp({ isBlocking, resolved }: Conversation): boolean {
  return isBlocking && !resolved
}

/** Where a conversation is, for the router: at its pin on the picture, or in the panel beside the run. */
export function linkToConversation(runId: string, { id, place }: Conversation, isBeside = false) {
  return place
    ? ({
        to: "/runs/$runId/$changeId",
        params: { runId, changeId: place.changeId },
        search: { mode: place.shotId, comment: id, ...(isBeside && { comments: "open" }) }
      } as const)
    : ({ to: "/runs/$runId", params: { runId }, search: { comments: "open", comment: id } } as const)
}

/** Tells the author of a message who hears about it outside this page. */
export function describeEmail({ mentions }: Pick<Message, "mentions">, authorId: string | undefined): string | null {
  const [first, ...others] = mentions.filter(({ id }) => id !== authorId)

  if (!first) {
    return null
  }

  const name = first.memberCount === null ? firstNameOf(first.name) : `${first.memberCount} people`
  const rest = others.length > 0 ? ` and ${others.length} more` : ""

  return `${name}${rest} ${rest || first.memberCount !== null ? "get" : "gets"} this by email`
}

/** How many messages fit before the ones in the middle fold into one line. */
const MOST_MESSAGES = 6
const LAST_MESSAGES = 3

/** Leaves out the middle of a long conversation, so that it starts with what it is about and ends with the news. */
export function foldMessages(messages: readonly Message[]): {
  first: readonly Message[]
  folded: readonly Message[]
  last: readonly Message[]
} {
  return messages.length > MOST_MESSAGES
    ? {
        first: messages.slice(0, 1),
        folded: messages.slice(1, -LAST_MESSAGES),
        last: messages.slice(-LAST_MESSAGES)
      }
    : { first: messages, folded: [], last: [] }
}
