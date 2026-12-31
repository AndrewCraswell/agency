import type { ParsedLocation } from "@tanstack/react-router"
import { z } from "zod"

const identifier = z.string().trim().min(1).max(150)
const post = z.strictObject({ post: identifier })
const correction = post.extend({ channel: identifier, attempt: identifier.optional() })

const record = z.union([
  post,
  correction,
  z.strictObject({ report: identifier }),
  z.strictObject({ conversation: identifier })
])

export type RecordLocation = z.infer<typeof record>

export type Correction = Omit<z.infer<typeof correction>, "post">

export type Navigate = (page: string, target?: RecordLocation | null, replace?: boolean) => void

const reportPages = new Set(["09.09", "09.10", "09.11", "09.12", "09.13", "09.14", "09.15", "09.18"])
const threadPages = new Set(["08.01", "08.02", "08.03", "08.04", "06.09"])

const postPages = new Set([
  "01.13",
  "01.14",
  "02.06",
  "02.09",
  "02.12",
  "02.14",
  "02.15",
  "05.04",
  "06.01",
  "06.02",
  "06.03",
  "06.04",
  "06.05",
  "06.07",
  "06.08",
  "06.10",
  "09.04",
  "09.06",
  "09.08",
  "09.16",
  "09.17",
  "09.19"
])

export function recordKind(page: string) {
  if (reportPages.has(page)) {
    return "report"
  }

  if (threadPages.has(page)) {
    return "conversation"
  }

  if (
    postPages.has(page) ||
    page.startsWith("03.") ||
    (page.startsWith("04.") && page > "04.02") ||
    (page.startsWith("07.") && !["07.01", "07.10"].includes(page))
  ) {
    return "post"
  }

  return undefined
}

export function targetFor(page: string, target?: RecordLocation | null) {
  const kind = recordKind(page)

  if (!target || !kind || !(kind in target)) {
    return undefined
  }

  if ("post" in target && !["06.05", "07.03"].includes(page)) {
    return { post: target.post }
  }

  return target
}

export function readTarget(page: string, search: ParsedLocation["search"]) {
  const fields = Object.entries(search).filter(([key]) =>
    ["post", "report", "conversation", "channel", "attempt"].includes(key)
  )

  if (!fields.length) {
    return {}
  }

  const parsed = record.safeParse(Object.fromEntries(fields))

  if (
    !parsed.success ||
    !targetFor(page, parsed.data) ||
    ("channel" in parsed.data && page !== "06.05" && (page !== "07.03" || !!parsed.data.attempt))
  ) {
    return { invalid: true }
  }

  return { target: parsed.data }
}
