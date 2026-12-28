import type { OrganizationPeople } from "../../../../../../review/model.ts"
import { findOutside, isAddress } from "../../../../team/TeamPage/components/invitedAddresses.ts"

export interface GuestToInvite {
  email: string
  projectId: string
  /** The domains whose people are in the organization already, or can join it. */
  ownDomains: readonly string[]
  organization: OrganizationPeople
}

/** Says why someone can't be a guest of a project. A guest has one project, and is from outside the organization. */
export function findGuestProblem({ email, projectId, ownDomains, organization }: GuestToInvite): string | null {
  if (!isAddress(email)) {
    return "Enter an email address"
  }

  const known = organization.people.find((person) => person.email?.toLowerCase() === email.toLowerCase())

  if (known?.guestOf) {
    return known.guestOf.id === projectId
      ? `${email} is on the list already.`
      : `${email} is already a guest in ${known.guestOf.name}.`
  }

  if (known) {
    return `${email} is already at ${organization.organization}.`
  }

  return findOutside([email], ownDomains).length === 0
    ? `People at ${organization.organization} can’t be guests.`
    : null
}
