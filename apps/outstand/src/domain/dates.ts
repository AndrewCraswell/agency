export const monthDay = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
export const weekday = (date: Date) => date.toLocaleDateString("en-US", { weekday: "short" }) + " " + date.getDate()

export function slotKey(date: string, hourly: boolean) {
  return hourly && date ? date.slice(0, 13) + ":00" : date
}

export function zoneName(date: Date, timeZone: string) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longGeneric" })

  return (
    format.formatToParts(date).find((part) => part.type === "timeZoneName")?.value ?? format.resolvedOptions().timeZone
  )
}
