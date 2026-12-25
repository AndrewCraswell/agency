import type { Organization } from "../domain/model"

export type Chat = Organization["conversations"][number]

export const sentiments = ["All sentiments", "Negative", "Positive", "Question", "Neutral"]
export const kinds = ["Comments and messages", "Comment", "Direct message"]
export const all = { sender: "All workspaces", channel: "All accounts", kind: kinds[0], sentiment: sentiments[0] }

export type ConversationFilter = typeof all

export function matchesConversation(c: Chat, filter: ConversationFilter, query: string, workspaceId: string) {
  return (
    (filter.sender === all.sender || filter.sender === workspaceId) &&
    (filter.sentiment === all.sentiment || c.sentiment === filter.sentiment) &&
    (filter.kind === all.kind || c.kind === filter.kind) &&
    (filter.channel === all.channel || c.channel === filter.channel) &&
    (!query ||
      [c.name, c.subject, c.body, workspaceId, c.channel, ...(c.followUps ?? []).map((item) => item.body)]
        .join(" ")
        .toLowerCase()
        .includes(query))
  )
}
