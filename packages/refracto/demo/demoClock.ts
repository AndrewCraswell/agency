const TIME_FIELDS = new Set(["answeredAt", "approvedAt", "changedAt", "createdAt", "resolvedAt", "startedAt", "week"])
const DAY_MS = 24 * 60 * 60 * 1000

/** Keeps the demo's times recent, so "6 min ago" and "Yesterday" stay true whenever someone opens it. */
export function createDemoClock(demoNow: string) {
  const start = Date.parse(demoNow)

  function move(value: string): string {
    const time = Date.parse(value)
    const now = Date.now()
    const isRecent = start - time < DAY_MS / 2
    const distance = isRecent ? now - start : Math.round((startOfDay(now) - startOfDay(start)) / DAY_MS) * DAY_MS

    return new Date(time + distance).toISOString()
  }

  return {
    /** Moves every time in a value so that the demo's day becomes today. */
    toNow<T>(value: T): T {
      return JSON.parse(JSON.stringify(value), (key, field: unknown) =>
        TIME_FIELDS.has(key) && typeof field === "string" ? move(field) : field
      ) as T
    },
    toDemoTime: (time: Date) => new Date(time.getTime() - Date.now() + start).toISOString()
  }
}

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0)
}
