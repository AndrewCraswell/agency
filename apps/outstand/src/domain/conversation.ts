import type { Organization } from "./model"

export function classifyMessage(text: string) {
  const normalized = text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll(/https?:\/\/\S+/g, " ")
    .replaceAll(/\b(?:no|without) (?:issues?|problems?|complaints?)\b|\bnot (?:bad|terrible)\b/g, "good")

  if (
    /\b(bad|awful|unhappy|disappointed|disappointing|broken|refund|issue|problem|terrible|wrong|hate|missing|damaged|rude|worst|unacceptable|overcharged|upset|cold food|lukewarm|delayed|never arrived|still waiting|arrived late|not (?:very |so )?(?:good|happy|great|working|satisfied)|(?:doesn't|won't|didn't) work)\b|😡|😠|👎|😢/u.test(
      normalized
    )
  ) {
    return "Negative"
  }

  if (
    normalized.includes("?") ||
    /^(?:hi[!, ]+|hello[!, ]+)?(?:what|when|where|why|which|how|can you|could you|do you|is there|are you)\b/.test(
      normalized.trim()
    )
  ) {
    return "Question"
  }

  if (
    /\b(thanks|great|good|amazing|love|loved|excellent|perfect|wonderful|fantastic|delicious|best|thank you|beautiful|recommend|helpful)\b|❤|😍|👍|🙌|😊/u.test(
      normalized
    )
  ) {
    return "Positive"
  }

  return "Neutral"
}

export function recordSampleMessage(
  organization: Organization,
  id: string,
  body: string,
  direction: "outbound" | "inbound",
  receivedAt: string
) {
  const index = organization.conversations.findIndex((c) => c.id === id)
  const chat = organization.conversations[index]
  const text = body.trim()

  if (!chat || !text || text.length > 60000) {
    return false
  }

  const key = "resolve-reply-" + id
  chat.followUps ??= []
  chat.followUps.push({ body: text, direction, receivedAt })

  if (direction === "outbound") {
    chat.reply = ""

    if (organization.preferences[key] === "yes") {
      chat.state = "Done"
    }

    delete organization.preferences[key]
  } else {
    chat.state = "Open"
    chat.sentiment = classifyMessage(text)
  }

  organization.preferences.selectedConversation = id
  organization.conversations.splice(index, 1)
  organization.conversations.unshift(chat)

  return true
}
