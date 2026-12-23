import type { Mode } from "../../review/model.ts"

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US")
}

/** Shows how much changed. A change too small to round up still shows that there is one. */
export function formatPercent(percent: number): string {
  return percent > 0 && percent < 0.005 ? "<0.01%" : `${percent.toFixed(2)}%`
}

export function formatDuration(milliseconds: number): string {
  return milliseconds < 1000 ? `${Math.round(milliseconds)}ms` : `${(milliseconds / 1000).toFixed(2)}s`
}

export function formatDate(time: string): string {
  return dayAndMonth.format(new Date(time))
}

/** Says how long ago something was, and gives the date once that is easier to place. */
export function formatAge(time: string, now: Date): string {
  const then = new Date(time)
  const elapsed = now.getTime() - then.getTime()

  if (elapsed < MINUTE_MS) {
    return "Just now"
  }

  if (elapsed < HOUR_MS) {
    return `${Math.floor(elapsed / MINUTE_MS)} min ago`
  }

  if (then.toDateString() === now.toDateString()) {
    return `${Math.floor(elapsed / HOUR_MS)} hr ago`
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)

  return then.toDateString() === yesterday.toDateString() ? "Yesterday" : formatDate(time)
}

/** Fits a time from `formatAge` into the middle of a sentence. */
export function inSentence(age: string): string {
  return age === "Yesterday" || age === "Just now" ? age.toLowerCase() : age
}

/** Names a mode the way every picture does, such as "Light, 1280 × 800". */
export function formatMode({ theme, width, height }: Mode): string {
  return `${theme}, ${width} × ${height}`
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
