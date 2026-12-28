import type { CompanyPeople, CompanyPerson } from "@better-apps/refracto/review/model"
import { companyPersonChangeSchema, newInvitationsSchema } from "@better-apps/refracto/review/schemas"
import { GenericServerException, NotFoundException, type Invitation, type WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import { holdInvitation, holdPeople, INVITATION_BUSY, type ClaimRecords, type Keep } from "./claims.ts"
import type { CompanyRecords, Invited } from "./companyRecords.ts"
import { readCompanyTeams, type CompanyLook } from "./companyTeams.ts"
import { notBuilt } from "./notBuilt.ts"
import { nameOf } from "./personName.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import type { Role } from "./role.ts"
import { refuse } from "./sameSite.ts"
import { readRole } from "./workosMembers.ts"

const DAYS_TO_ANSWER = 7

/** Each one is an email, and takes a few requests to WorkOS. */
const MOST_INVITATIONS = 50
const MOST_AT_ONCE = 5

const NO_INVITATION = "This invitation is gone. Someone took it back, or the person has joined."
const NO_PERSON = "This person isn’t in the company anymore."
const NO_TEAM = "One of these teams is gone. Choose the teams again."
const LAST_ADMIN = "Make someone else an admin first."

/** What WorkOS says about someone who has a place in the company already. */
const HAS_PLACE = new Set(["email_already_invited_to_organization", "user_already_organization_member"])

type Choice = Pick<Invited, "email" | "role" | "teamIds">

interface Member {
  id: string
  name: string
  email: string
  role: Role
  /** Their place in the company at WorkOS. */
  membershipId: string
}

export interface CompanyPeopleOptions {
  workos: Pick<WorkOS, "userManagement">
  records: ClaimRecords &
    Pick<
      CompanyRecords,
      | "changeInvitation"
      | "prolongInvitation"
      | "changeTeamsOf"
      | "deleteInvitation"
      | "findCompanies"
      | "findInvitation"
      | "findRemoved"
      | "listInvitations"
      | "listTeams"
      | "removePerson"
      | "saveInvitation"
    >
}

/** The people of a company, and who is invited. WorkOS knows them, and sends the emails. */
export function companyPeople({ workos, records }: CompanyPeopleOptions) {
  const { userManagement: users } = workos

  /** Everyone who works there now. */
  async function readMembers({ company }: CompanyLook): Promise<Member[]> {
    const organizationId = company.workosOrganizationId

    const [memberships, accounts] = await Promise.all([
      users.listOrganizationMemberships({ organizationId, statuses: ["active"] }).then((list) => list.autoPagination()),
      users.listUsers({ organizationId }).then((list) => list.autoPagination())
    ])

    const accountOf = new Map(accounts.map((account) => [account.id, account]))

    const members = memberships.flatMap((membership) => {
      const account = accountOf.get(membership.userId)

      return account
        ? [
            {
              id: account.id,
              name: nameOf(account),
              email: account.email,
              role: readRole(membership),
              membershipId: membership.id
            }
          ]
        : []
    })

    const removed = await records.findRemoved(
      company.organizationId,
      members.map(({ email }) => email)
    )

    return members.filter(({ email }) => !removed.has(email))
  }

  /** Someone can have accepted at WorkOS already. They count as invited until they have joined. */
  async function readEveryone(look: CompanyLook) {
    const [invited, members] = await Promise.all([
      records.listInvitations(look.company.organizationId),
      readMembers(look)
    ])

    const addresses = new Set(invited.map(({ email }) => email))

    return { invited, members: members.filter(({ email }) => !addresses.has(email.toLowerCase())) }
  }

  async function list(look: CompanyLook): Promise<Response> {
    const [{ invited, members }, { teams }] = await Promise.all([readEveryone(look), readCompanyTeams(records, look)])
    const named = teams.map(({ summary, userIds }) => ({ id: summary.id, name: summary.name, userIds }))

    const pickTeams = (isIn: (team: (typeof named)[number]) => boolean) =>
      named.filter(isIn).map(({ id, name }) => ({ id, name }))

    const waiting = invited.map(({ id, email, role, teamIds, expiresAt }): CompanyPerson => ({
      id,
      name: null,
      email,
      role,
      teams: pickTeams((team) => teamIds.includes(team.id)),
      guestOf: null,
      joinedAt: null,
      expiresAt: expiresAt.toISOString()
    }))

    const working = members
      .toSorted((one, other) => Number(isMe(look, other)) - Number(isMe(look, one)) || compareNames(one, other))
      .map(({ membershipId: _, ...member }): CompanyPerson => ({
        ...member,
        teams: pickTeams(({ userIds }) => userIds.includes(member.id)),
        guestOf: null,
        joinedAt: null,
        expiresAt: null
      }))

    const answer: CompanyPeople = {
      company: look.company.organizationName,
      people: [...waiting, ...working],
      canChange: look.role === "admin"
    }

    return Response.json(answer)
  }

  async function invite(look: CompanyLook, request: Request): Promise<Response> {
    const { data: asked } = newInvitationsSchema.safeParse(await request.json().catch(() => null))

    if (!asked) {
      return refuse(400, "Enter an email address, and choose a role.")
    }

    if (asked.projectId !== null) {
      return notBuilt("guests")
    }

    const { role, teamIds } = asked
    const emails = Array.from(new Set(asked.emails.map((email) => email.toLowerCase())))

    if (emails.length > MOST_INVITATIONS) {
      return refuse(400, `Invite up to ${MOST_INVITATIONS} people at once.`)
    }

    const [{ invited, members }, { teams }] = await Promise.all([readEveryone(look), readCompanyTeams(records, look)])
    const known = new Set([...invited, ...members].map(({ email }) => email.toLowerCase()))
    const taken = emails.find((email) => known.has(email))

    if (taken) {
      return refuse(409, `${taken} is on the list already.`)
    }

    if (!teamIds.every((id) => teams.some(({ summary }) => summary.id === id))) {
      return refuse(409, NO_TEAM)
    }

    const failures = await inParts(emails, (email) => attempted(send(look, { email, role, teamIds })))
    const errors = failures.filter((failure) => failure instanceof Error)

    if (errors.length === 0) {
      return Response.json({})
    }

    console.error("Some invitations weren’t sent.", ...errors)

    return refuse(
      503,
      errors.length === emails.length
        ? NOT_ANSWERING
        : `${emails.length - errors.length} of ${emails.length} invitations were sent. The list shows which ones.`
    )
  }

  /** WorkOS sends the email. */
  async function send(look: CompanyLook, choice: Choice, keep: Keep = noClaim): Promise<void> {
    const { company, person } = look

    async function ask() {
      await keep()

      return users.sendInvitation({
        email: choice.email,
        organizationId: company.workosOrganizationId,
        roleSlug: choice.role,
        inviterUserId: person.id,
        expiresInDays: DAYS_TO_ANSWER
      })
    }

    const invitation = await ask().catch(async (error: Error) => {
      if (!(error instanceof GenericServerException) || !HAS_PLACE.has(error.code ?? "")) {
        throw error
      }

      // They aren't on the list, so WorkOS only kept what is left of an older invitation, or of someone who was removed.
      await withdraw(look, choice.email, keep)

      return ask()
    })

    const { email, role, teamIds } = choice

    const saved = await attempted(
      records.saveInvitation({
        id: invitation.id,
        organizationId: company.organizationId,
        email,
        role,
        teamIds,
        invitedBy: person.name,
        expiresAt: new Date(invitation.expiresAt)
      })
    )

    if (saved instanceof Error) {
      await withdraw(look, email)
      throw saved
    }
  }

  /** WorkOS keeps a place in the company for everyone who is invited, and doesn't take it away with the invitation. */
  async function withdraw({ company }: CompanyLook, email: string, keep: Keep = noClaim): Promise<void> {
    const organizationId = company.workosOrganizationId
    const sent = await users.listInvitations({ organizationId, email })

    for (const { id, state } of sent.data) {
      if (state === "pending") {
        await keep()
        await users.revokeInvitation(id)
      }
    }

    const { data: accounts } = await users.listUsers({ email })

    for (const { id: userId } of accounts) {
      const places = await users.listOrganizationMemberships({
        organizationId,
        userId,
        statuses: ["active", "inactive", "pending"]
      })

      for (const { id } of places.data) {
        await keep()
        await users.deleteOrganizationMembership(id)
      }
    }
  }

  const isOwn = async ({ company }: CompanyLook, id: string) =>
    (await records.findInvitation(id))?.organizationId === company.organizationId

  /** Only works on an invitation to the company of the open project. */
  async function holdOwn(
    look: CompanyLook,
    id: string,
    work: (invited: Invited, keep: Keep) => Promise<void>
  ): Promise<Response> {
    const refuseGone = () => refuse(404, NO_INVITATION)

    if (!(await isOwn(look, id))) {
      return refuseGone()
    }

    return holdInvitation(records, {
      id,
      refuseGone,
      async work(invited, keep) {
        await work(invited, keep)

        return Response.json({})
      }
    })
  }

  /** Gives the person the whole time to answer again. */
  const sendAgain = (look: CompanyLook, id: string) =>
    holdOwn(look, id, async (invited, keep) => {
      const invitation = await users.getInvitation(id).catch(nullIfMissing)

      if (invitation?.state === "pending") {
        await keep()
        const { expiresAt } = await users.resendInvitation(id)
        await records.prolongInvitation(id, new Date(expiresAt))
      } else {
        // WorkOS only sends an email once more while the invitation works.
        await withdraw(look, invited.email, keep)
        await send(look, invited, keep)
      }
    })

  const takeBack = (look: CompanyLook, id: string) =>
    holdOwn(look, id, async ({ email }, keep) => {
      await withdraw(look, email, keep)
      await keep()
      await records.deleteInvitation(id)
    })

  async function changeInvited(look: CompanyLook, id: string, choices: Partial<Choice>): Promise<Response> {
    if (!(await isOwn(look, id))) {
      return refuse(404, NO_INVITATION)
    }

    if (await records.changeInvitation(id, choices)) {
      return Response.json({})
    }

    return (await isOwn(look, id)) ? refuse(409, INVITATION_BUSY) : refuse(404, NO_INVITATION)
  }

  /** Finds someone who works there, and whether nobody else is an admin. Only counts while no other request changes people. */
  async function findMember(look: CompanyLook, id: string): Promise<(Member & { isLastAdmin: boolean }) | null> {
    const { members } = await readEveryone(look)
    const member = members.find((other) => other.id === id)
    const hasOtherAdmin = members.some((other) => other.id !== id && other.role === "admin")

    return member ? { ...member, isLastAdmin: member.role === "admin" && !hasOtherAdmin } : null
  }

  async function change(look: CompanyLook, id: string, request: Request): Promise<Response> {
    const { data: asked } = companyPersonChangeSchema.safeParse(await request.json().catch(() => null))

    if (asked?.isGuest === false) {
      return notBuilt("guests")
    }

    if (!asked?.role && !asked?.teamIds) {
      return refuse(400, "Choose a role or teams.")
    }

    const { role, teamIds } = asked

    if (teamIds) {
      const { teams } = await readCompanyTeams(records, look)

      if (!teamIds.every((teamId) => teams.some(({ summary }) => summary.id === teamId))) {
        return refuse(409, NO_TEAM)
      }
    }

    if (isInvitation(id)) {
      return changeInvited(look, id, { role, teamIds })
    }

    return holdPeople(records, look.company.organizationId, async (keep) => {
      const member = await findMember(look, id)

      if (!member) {
        return refuse(404, NO_PERSON)
      }

      if (role && role !== member.role) {
        if (member.isLastAdmin) {
          return refuse(409, LAST_ADMIN)
        }

        await keep()
        await users.updateOrganizationMembership(member.membershipId, { roleSlug: role })
      }

      if (teamIds) {
        await keep()
        await records.changeTeamsOf(look.company.organizationId, member, teamIds)
      }

      return Response.json({})
    })
  }

  async function remove(look: CompanyLook, id: string): Promise<Response> {
    if (isInvitation(id)) {
      return takeBack(look, id)
    }

    return holdPeople(records, look.company.organizationId, async (keep) => {
      const member = await findMember(look, id)

      if (!member) {
        return refuse(404, NO_PERSON)
      }

      if (member.isLastAdmin) {
        return refuse(409, LAST_ADMIN)
      }

      await keep()
      // This alone keeps them out. Their place at WorkOS only matters for the next invitation, which clears it.
      await records.removePerson(look.company.organizationId, member)
      const left = await attempted(users.deleteOrganizationMembership(member.membershipId))

      if (left instanceof Error) {
        console.error("WorkOS still has someone who was removed.", left)
      }

      return Response.json({})
    })
  }

  return { list, invite, sendAgain, change, remove }
}

/** For something new, which no other request can know yet. */
const noClaim: Keep = () => Promise.resolve()

/** WorkOS starts every ID with what it is for. */
const isInvitation = (id: string) => id.startsWith("invitation_")

const isMe = ({ person }: CompanyLook, { id }: { id: string }) => id === person.id

const compareNames = (one: { name: string }, other: { name: string }) => one.name.localeCompare(other.name, "en")

function nullIfMissing(error: Error): Invitation | null {
  if (error instanceof NotFoundException) {
    return null
  }

  throw error
}

/** A few at a time, because WorkOS refuses too many requests at once. */
async function inParts<Item, Result>(items: readonly Item[], work: (item: Item) => Promise<Result>): Promise<Result[]> {
  const results: Result[] = []

  for (let start = 0; start < items.length; start += MOST_AT_ONCE) {
    results.push(...(await Promise.all(items.slice(start, start + MOST_AT_ONCE).map(work))))
  }

  return results
}
