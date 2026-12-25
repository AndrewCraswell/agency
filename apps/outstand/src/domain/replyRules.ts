import type { Organization, Post } from "./model"

type Variants = Post["variants"]

type Chat = Organization["conversations"][number]

export const replySentiments = ["Positive", "Negative", "Neutral", "Question"] as const

export function replyRuleKey(v: Variants) {
  if (v.auto !== "on") {
    return ""
  }

  return JSON.stringify([v.keywords, v.replyCondition, v.replyKeyword, v.replyType, v.reply, v.reviewReplies])
}

function tokens(text: string) {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ") ?? ""
  )
}

function phrases(value = "") {
  return value.split(",").map(tokens).filter(Boolean)
}

export function replyRuleError(v: Variants) {
  if (v.auto !== "on") {
    return ""
  }

  if (
    v.replyCondition &&
    v.replyCondition !== "Keyword" &&
    !replySentiments.some((item) => item === v.replyCondition)
  ) {
    return "Choose a sentiment or another keyword."
  }

  if ((v.keywords?.length ?? 0) > 500 || (v.replyKeyword?.length ?? 0) > 500) {
    return "Use up to 500 characters in each keyword list."
  }

  if (v.replyCondition === "Keyword" && !phrases(v.replyKeyword).length) {
    return "Enter an additional keyword or remove that condition."
  }

  if (!phrases(v.keywords).length && !v.replyCondition) {
    return "Add a keyword or sentiment so the rule can match specific comments."
  }

  if (v.replyType && !["Fixed reply", "Suggested reply"].includes(v.replyType)) {
    return "Choose a fixed or suggested reply."
  }

  if (!v.reply?.trim() || v.reply.length > 2000) {
    return "Enter up to 2,000 characters of customer-facing reply text."
  }

  return ""
}

export function needsReplyReview(v: Variants, requireSuggested: boolean) {
  return v.reviewReplies !== "off" || (v.replyType === "Suggested reply" && requireSuggested)
}

export function matchReplyRule(
  v: Variants,
  body: string,
  sentiment: Chat["sentiment"]
): NonNullable<Chat["autoReply"]>["matched"] | undefined {
  if (!body.trim() || v.auto !== "on" || replyRuleError(v)) {
    return
  }

  const keywords = phrases(v.keywords)
  const comment = " " + tokens(body) + " "
  const contains = (phrase: string) => comment.includes(" " + phrase + " ")

  if (keywords.length && !keywords.some(contains)) {
    return
  }

  if (v.replyCondition === "Keyword") {
    return phrases(v.replyKeyword).some(contains) ? "Keywords" : undefined
  }

  if (v.replyCondition) {
    if (v.replyCondition !== sentiment) {
      return
    }

    return keywords.length ? "Keywords and sentiment" : "Sentiment"
  }

  return "Keywords"
}
