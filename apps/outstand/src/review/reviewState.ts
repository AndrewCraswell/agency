import type { Post } from "../domain/model"

const labels = new Map([
  ["In review", "Waiting for you"],
  ["Changes requested", "Changes"]
])

export function queueLabel(status: string) {
  return labels.get(status) ?? status
}

export function reviewEntryKey(entry: { at?: string; channels?: string[] }, index: number) {
  return [entry.at, entry.channels?.join(","), index].join("/")
}

export function reviewMoment(value: number | string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  })
}

export function reviewDate(post: Post) {
  if (post.reviewBy) {
    const day = new Date(post.reviewBy)
    const today = new Date()
    const next = new Date(today)
    next.setDate(today.getDate() + 1)

    const time = day.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: day.getMinutes() ? "2-digit" : undefined
    })

    if (day.toDateString() === today.toDateString()) {
      return "today at " + time
    }

    if (day.toDateString() === next.toDateString()) {
      return "tomorrow at " + (time === "12 PM" ? "noon" : time)
    }

    return day.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + " at " + time
  }

  return "No deadline"
}

export function wordingChange(body: string, other: string) {
  const words = body.match(/\s+|\S+/g) ?? []
  const compared = other.match(/\s+|\S+/g) ?? []
  let start = 0

  while (start < words.length && words[start] === compared[start]) {
    start++
  }

  let end = words.length
  let j = compared.length

  while (end > start && j > start && words[end - 1] === compared[j - 1]) {
    end--
    j--
  }

  return {
    before: words.slice(0, start).join(""),
    changed: words.slice(start, end).join(""),
    after: words.slice(end).join("")
  }
}

export function changedExcerpt(body: string, other: string) {
  if (body === other) {
    return "Same wording"
  }

  const { before, changed, after } = wordingChange(body, other)
  const leading = before.split(/\r?\n/).at(-1) ?? ""
  const trailing = after.split(/\r?\n/, 1)[0]
  const excerpt = leading.slice(-32) + changed + trailing.slice(0, 40)

  return (
    (leading.length > 32 ? "…" : "") + excerpt.slice(0, 180) + (trailing.length > 40 || excerpt.length > 180 ? "…" : "")
  )
}

export function reviewChannel(post: Post) {
  return (
    post.channels.find((c) => post.delivery?.[c]?.status === "Changes requested") ??
    post.channels.find((c) => c === "LinkedIn") ??
    post.channels[0]
  )
}
