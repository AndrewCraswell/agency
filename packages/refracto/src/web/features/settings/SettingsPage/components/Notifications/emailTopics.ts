import type { EmailTopic } from "../../../../../../review/model.ts"

/** Everything someone can get an email about. What needs them comes first. */
export const emailTopics: readonly { topic: EmailTopic; label: string }[] = [
  { topic: "mention", label: "Someone mentions you" },
  { topic: "reply", label: "Someone answers you" },
  { topic: "review", label: "A review waits for you" },
  { topic: "outcome", label: "Your run is approved, or needs changes" },
  { topic: "resolved", label: "Your comment is resolved" }
]
