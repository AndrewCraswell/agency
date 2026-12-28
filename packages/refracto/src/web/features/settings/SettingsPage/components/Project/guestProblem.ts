import type { CompanyPeople } from "../../../../../../review/model.ts"
import { findOutside, isAddress } from "../../../../team/TeamPage/components/invitedAddresses.ts"

export interface GuestToInvite {
  email: string
  projectId: string
  /** The domains whose people are in the company already, or can join it. */
  ownDomains: readonly string[]
  company: CompanyPeople
}

/** Says why someone can't be a guest of a project. A guest has one project, and is from outside the company. */
export function findGuestProblem({ email, projectId, ownDomains, company }: GuestToInvite): string | null {
  if (!isAddress(email)) {
    return "Enter an email address"
  }

  const known = company.people.find((person) => person.email?.toLowerCase() === email.toLowerCase())

  if (known?.guestOf) {
    return known.guestOf.id === projectId
      ? `${email} is on the list already.`
      : `${email} is already a guest in ${known.guestOf.name}.`
  }

  if (known) {
    return `${email} is already at ${company.company}.`
  }

  return findOutside([email], ownDomains).length === 0 ? `People at ${company.company} can’t be guests.` : null
}
