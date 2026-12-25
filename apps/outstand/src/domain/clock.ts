export function resolveInstant({ localTime, zone, offset }: { localTime: string; zone: string; offset?: string }) {
  const wall = Date.parse(localTime + "Z")

  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== localTime || /^[+-]/.test(zone)) {
    return
  }

  try {
    const formatter = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })

    const local = (t: number) => {
      return formatter.format(t).replace(" ", "T")
    }

    const offsets = new Set(
      [-86400000, 0, 86400000].map((delta) => Date.parse(local(wall + delta) + "Z") - wall - delta)
    )

    const possible = [...offsets].flatMap((delta) => {
      const t = wall - delta

      return local(t) === localTime && (!offset || Date.parse(localTime + offset) === t) ? [t] : []
    })

    if (possible.length === 1) {
      return possible[0]
    }
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error
    }
  }
}

export function workspaceZone(preferences: Record<string, string>, workspaceId: string) {
  const zone = preferences[workspaceId + "Scheduling time zone"]

  if (!zone) {
    return "America/Los_Angeles"
  }

  return zone
}

export function scheduleInstant(date: string, zone: string) {
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(date)) {
    return Date.parse(date)
  }

  return resolveInstant({ localTime: date, zone })
}
