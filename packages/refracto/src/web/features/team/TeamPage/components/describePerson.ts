import type { OrganizationPerson } from "../../../../../review/model.ts"

const DAY_MS = 24 * 60 * 60 * 1000
const MOST_TEAMS = 2

/** Someone who hasn't answered yet only has an address. */
export function titleOf({ name, email }: OrganizationPerson): string {
  return name ?? email ?? "Someone"
}

/** The short name for a sentence about someone. An address stays whole. */
export function callOf(person: OrganizationPerson): string {
  return person.name?.split(" ")[0] ?? titleOf(person)
}

/** Names the first teams and counts the rest, because someone can be in many. */
export function describePlaces({ teams, guestOf }: OrganizationPerson): string {
  if (guestOf) {
    return `Guest in ${guestOf.name}`
  }

  if (teams.length === 0) {
    return "No team"
  }

  const names = teams.map(({ name }) => name)
  const more = names.length - MOST_TEAMS

  return more > 0 ? `${names.slice(0, MOST_TEAMS).join(", ")}, and ${more} more` : names.join(", ")
}

export function describeTimeLeft(expiresAt: string, now: Date): string {
  const timeLeft = Date.parse(expiresAt) - now.getTime()

  if (timeLeft <= 0) {
    return "Invitation expired"
  }

  const days = Math.max(1, Math.round(timeLeft / DAY_MS))

  return `Invited, ${days} ${days === 1 ? "day" : "days"} left`
}
