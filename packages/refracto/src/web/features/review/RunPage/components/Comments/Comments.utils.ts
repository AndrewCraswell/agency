import { groupBy } from "es-toolkit"
import type { Change, Conversation, RunDetails } from "../../../../../../review/model.ts"
import { isHoldingUp } from "../../../../../shared/components/Conversation/Conversation.utils.ts"

export type CommentFilter = "me" | "open" | "resolved"

export interface CommentGroup {
  id: "blocking" | "here" | "rest"
  label: string
  conversations: readonly Conversation[]
}

export interface CommentGroupOptions {
  filter: CommentFilter
  search: string
  meId: string | undefined
  /** The change on screen, whose comments come first. */
  changeId?: string
}

/** From this many conversations about one story, they share one line in the list. */
const LEAST_TOGETHER = 3

export function findChange({ changes }: RunDetails, { place }: Conversation): Change | undefined {
  return changes.find(({ id }) => id === place?.changeId)
}

/** Says what a conversation is about, the way the list of changes does. */
export function describeSubject(run: RunDetails, conversation: Conversation): { title: string; subtitle: string } {
  const { title, subtitle } = findChange(run, conversation) ?? { title: "Whole run", subtitle: "" }

  return { title, subtitle }
}

/** Picks the conversations to list. The ones that hold up the run come first, then the story on screen. */
export function groupComments(
  run: RunDetails,
  conversations: readonly Conversation[],
  { filter, search, meId, changeId }: CommentGroupOptions
): readonly CommentGroup[] {
  const text = search.trim().toLowerCase()
  const found = conversations.filter(
    (conversation) => fits(conversation, filter, meId) && describeAll(run, conversation).includes(text)
  )
  const blocking = found.filter(isHoldingUp)
  const others = found.filter((conversation) => !isHoldingUp(conversation))
  const here = others.filter(({ place }) => changeId !== undefined && place?.changeId === changeId)
  const rest = others.filter((conversation) => !here.includes(conversation))
  const groups: readonly CommentGroup[] = [
    { id: "blocking", label: "Has to be resolved first", conversations: blocking },
    { id: "here", label: "This story", conversations: here },
    { id: "rest", label: nameRest(blocking.length, here.length), conversations: rest }
  ]

  return groups.filter((group) => group.conversations.length > 0)
}

/** Puts several conversations about the same story on one line, where the first of them was. */
export function bundleComments(conversations: readonly Conversation[]): readonly (readonly Conversation[])[] {
  const byChange = groupBy([...conversations], ({ id, place }) => place?.changeId ?? id)

  return Object.values(byChange).flatMap((together) =>
    together.length < LEAST_TOGETHER ? together.map((conversation) => [conversation]) : [together]
  )
}

function fits({ resolved, messages }: Conversation, filter: CommentFilter, meId: string | undefined): boolean {
  if (filter === "resolved") {
    return resolved !== null
  }

  // Someone mentioned this person, or answered where they took part.
  const isForMe = messages.some(({ author, mentions }) => author.id === meId || mentions.some(({ id }) => id === meId))

  return resolved === null && (filter === "open" || isForMe)
}

function describeAll(run: RunDetails, conversation: Conversation): string {
  const { title, subtitle } = describeSubject(run, conversation)
  const words = conversation.messages.flatMap(({ author, text }) => [author.name, text])

  return [title, subtitle, conversation.place?.part, ...words].join(" ").toLowerCase()
}

function nameRest(blockingCount: number, hereCount: number): string {
  if (hereCount > 0) {
    return "Rest of the run"
  }

  return blockingCount > 0 ? "Other conversations" : "Conversations"
}
