import type { ScreenSize } from "../../review/model.ts"

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

const dayAndMonth = {
  short: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }),
  long: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" })
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US")
}

/** Shows how much changed. A change too small to round up still shows that there is one. */
export function formatPercent(percent: number): string {
  return percent > 0 && percent < 0.005 ? "<0.01%" : `${percent.toFixed(2)}%`
}

/** Says how long one step took, such as "34 ms" or "5.02 s". */
export function formatDuration(milliseconds: number): string {
  return milliseconds < 1000 ? `${Math.round(milliseconds)} ms` : `${(milliseconds / 1000).toFixed(2)} s`
}

/** Says how long something with many steps took, such as "0.4 s". */
export function formatSeconds(milliseconds: number): string {
  return `${(milliseconds / 1000).toFixed(1)} s`
}

/** Says how long a whole run took, such as "1 min 12 s". */
export function formatRunTime(milliseconds: number): string {
  const seconds = Math.max(1, Math.round(milliseconds / 1000))
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60

  if (minutes === 0) {
    return `${seconds} s`
  }

  return rest > 0 ? `${minutes} min ${rest} s` : `${minutes} min`
}

export function formatDate(time: string, month: keyof typeof dayAndMonth = "short"): string {
  return dayAndMonth[month].format(new Date(time))
}

/** Names the day something happened, such as "Today" or "20 Dec". A heading has room for the whole month. */
export function formatDay(time: string, now: Date, month: keyof typeof dayAndMonth = "short"): string {
  const day = new Date(time).toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)

  if (day === now.toDateString()) {
    return "Today"
  }

  return day === yesterday.toDateString() ? "Yesterday" : formatDate(time, month)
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

  const day = formatDay(time, now)

  return day === "Today" ? `${Math.floor(elapsed / HOUR_MS)} hr ago` : day
}

/** Fits a time from `formatAge` into the middle of a sentence. */
export function inSentence(age: string): string {
  return age === "Yesterday" || age === "Just now" ? age.toLowerCase() : age
}

/** Fits a time from `formatAge` after what happened then, such as "Started yesterday" or "Started on 20 Dec". */
export function afterVerb(age: string): string {
  return /^\d+ \p{Lu}/u.test(age) ? `on ${age}` : inSentence(age)
}

/** A size never breaks across two lines, wherever it is. */
export function formatScreen({ width, height }: ScreenSize): string {
  return `${width}\u00a0×\u00a0${height}`
}

/** Names a mode with its exact screen size, such as "Light Mobile, 390 × 844". */
export function formatMode(name: string, size: ScreenSize | null): string {
  return size ? `${name}, ${formatScreen(size)}` : name
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
