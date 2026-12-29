import type { OrganizationPeople, OrganizationPerson } from "@better-apps/refracto/review/model"
import { organizationPersonChangeSchema, newInvitationsSchema } from "@better-apps/refracto/review/schemas"
import { GenericServerException, NotFoundException, type Invitation, type WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import { holdInvitation, holdOrganization, INVITATION_BUSY, type ClaimRecords, type Keep } from "./claims.ts"
import { givePlace } from "./givePlace.ts"
import { notBuilt } from "./notBuilt.ts"
import { organizationMembers, type OrganizationMembersOptions, type Member } from "./organizationMembers.ts"
import type { AwaitedPlace, Invited, OrganizationRecords } from "./organizationRecords.ts"
import { readOrganizationTeams, type OrganizationLook } from "./organizationTeams.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import type { Role } from "./role.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const DAYS_TO_ANSWER = 7

/** Each one is an email, and takes a few requests to WorkOS. */
const MOST_INVITATIONS = 50
const MOST_AT_ONCE = 5

const NO_INVITATION = "This invitation is gone. Someone took it back, or the person has joined."
const NO_PERSON = "This person isn’t in the organization anymore."
const NO_TEAM = "One of these teams is gone. Choose the teams again."
const PROJECT_GONE = "This project is gone. Choose another one."
const NOT_FOR_GUESTS = "A guest can’t be an admin or in a team."
const LAST_ADMIN = "Make someone else an admin first."

/** What WorkOS says about someone who has a place in the organization already. */
const HAS_PLACE = new Set(["email_already_invited_to_organization", "user_already_organization_member"])

/** What WorkOS says about someone whom it doesn't send an email that names no organization. */
const HAS_ACCOUNT = new Set(["email_already_invited", "user_already_exists"])

type Choice = Pick<Invited, "email" | "projectId" | "role" | "teamIds">

/** Someone can't get the email for guests, because they have an account or another invitation. */
class HasAccountError extends Error {
  override name = "HasAccountError"
}

export interface OrganizationPeopleOptions {
  workos: Pick<WorkOS, "userManagement">
  records: ClaimRecords &
    OrganizationMembersOptions["records"] &
    Pick<
      OrganizationRecords,
      | "changeGuest"
      | "changeInvitation"
      | "changeTeamsOf"
      | "deleteGuest"
      | "deleteInvitation"
      | "findOrganizations"
      | "findInvitation"
      | "listAwaited"
      | "listGuests"
      | "listTeams"
      | "prolongInvitation"
      | "removePerson"
      | "saveInvitation"
    >
  /** Ends the wait of runs that waited for nobody else, as far as this admin may approve them. */
  settleRuns(this: void, places: readonly AwaitedPlace[], admin: Reviewer): Promise<void>
}

/** The people of an organization, and who is invited. WorkOS knows them, and sends the emails. */
export function organizationPeople({ workos, records, settleRuns }: OrganizationPeopleOptions) {
  const { userManagement: users } = workos
  const { readEveryone } = organizationMembers({ workos, records })

  async function list(look: OrganizationLook): Promise<Response> {
    const [{ invited, members }, { teams, projects }, guests] = await Promise.all([
      readEveryone(look),
      readOrganizationTeams(records, look),
      records.listGuests(look.organization.organizationId)
    ])

    const projectOf = new Map(projects.map(({ id, name }) => [id, { id, name }]))
    const named = teams.map(({ summary, userIds }) => ({ id: summary.id, name: summary.name, userIds }))

    const pickTeams = (isIn: (team: (typeof named)[number]) => boolean) =>
      named.filter(isIn).map(({ id, name }) => ({ id, name }))

    // The name of a project that someone can't open could tell them about it, so its guests stay out.
    const waiting = invited.flatMap(({ id, email, role, teamIds, projectId, expiresAt }): OrganizationPerson[] => {
      const guestOf = projectId === null ? null : projectOf.get(projectId)

      return guestOf === undefined
        ? []
        : [
            {
              id,
              name: null,
              email,
              role,
              teams: pickTeams((team) => teamIds.includes(team.id)),
              guestOf,
              joinedAt: null,
              expiresAt: expiresAt.toISOString()
            }
          ]
    })

    const visiting = guests.flatMap(({ projectId, joinedAt, ...guest }): OrganizationPerson[] => {
      const guestOf = projectOf.get(projectId)

      return guestOf ? [{ ...guest, teams: [], guestOf, joinedAt: joinedAt.toISOString(), expiresAt: null }] : []
    })

    const working = members
      .toSorted((one, other) => Number(isMe(look, other)) - Number(isMe(look, one)) || compareNames(one, other))
      .map(({ membershipId: _, ...member }): OrganizationPerson => ({
        ...member,
        teams: pickTeams(({ userIds }) => userIds.includes(member.id)),
        guestOf: null,
        joinedAt: null,
        expiresAt: null
      }))

    const answer: OrganizationPeople = {
      organization: look.organization.organizationName,
      people: [...waiting, ...working, ...visiting],
      canChange: look.role === "admin"
    }

    return Response.json(answer)
  }

  async function invite(look: OrganizationLook, request: Request): Promise<Response> {
    const { data: asked } = newInvitationsSchema.safeParse(await request.json().catch(() => null))

    if (!asked) {
      return refuse(400, "Enter an email address, and choose a role.")
    }

    const { role, teamIds, projectId } = asked
    const emails = Array.from(new Set(asked.emails.map((email) => email.toLowerCase())))

    if (emails.length > MOST_INVITATIONS) {
      return refuse(400, `Invite up to ${MOST_INVITATIONS} people at once.`)
    }

    const [{ invited, members }, { teams, projects }, guests] = await Promise.all([
      readEveryone(look),
      readOrganizationTeams(records, look),
      records.listGuests(look.organization.organizationId)
    ])

    const known = new Set([...invited, ...members, ...guests].map(({ email }) => email.toLowerCase()))
    const taken = emails.find((email) => known.has(email))

    if (taken) {
      return refuse(409, `${taken} is on the list already.`)
    }

    if (!teamIds.every((id) => teams.some(({ summary }) => summary.id === id))) {
      return refuse(409, NO_TEAM)
    }

    if (projectId !== null && !projects.some(({ id }) => id === projectId)) {
      return refuse(409, PROJECT_GONE)
    }

    const failures = await inParts(emails, (email) => attempted(send(look, { email, role, teamIds, projectId })))
    const errors = failures.filter((failure) => failure instanceof Error)

    if (errors.length === 0) {
      return Response.json({})
    }

    if (errors.length === emails.length && errors.every((error) => error instanceof HasAccountError)) {
      return notBuilt("guestsWithAccount")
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
  async function send(look: OrganizationLook, choice: Choice, keep: Keep = noClaim): Promise<void> {
    const { organization, person } = look
    const isGuest = choice.projectId !== null
    const place = isGuest ? {} : { organizationId: organization.workosOrganizationId, roleSlug: choice.role }

    async function ask() {
      await keep()

      return users.sendInvitation({
        ...place,
        email: choice.email,
        inviterUserId: person.id,
        expiresInDays: DAYS_TO_ANSWER
      })
    }

    const invitation = await ask().catch(async (error: Error) => {
      const code = error instanceof GenericServerException ? (error.code ?? "") : ""

      if (isGuest && HAS_ACCOUNT.has(code)) {
        throw new HasAccountError("They have an account or another invitation.", { cause: error })
      }

      if (isGuest || !HAS_PLACE.has(code)) {
        throw error
      }

      // They aren't on the list, so WorkOS only kept what is left of an older invitation, or of someone who was removed.
      await clearPlace(look, choice.email, keep)

      return ask()
    })

    const { email, role, teamIds, projectId } = choice

    const saved = await attempted(
      records.saveInvitation({
        id: invitation.id,
        organizationId: organization.organizationId,
        email,
        role,
        projectId,
        teamIds,
        invitedBy: person.name,
        expiresAt: new Date(invitation.expiresAt)
      })
    )

    if (saved instanceof Error) {
      await withdraw(look, { ...choice, id: invitation.id })
      throw saved
    }
  }

  /**
   * A guest has no place in the organization, and the invitation of one names no organization, also after an admin made
   * them a member.
   */
  async function withdraw(
    look: OrganizationLook,
    { id, email, projectId }: Choice & { id: string },
    keep: Keep = noClaim
  ): Promise<void> {
    const invitation = await users.getInvitation(id).catch(nullIfMissing)

    if (invitation?.state === "pending") {
      await keep()
      await users.revokeInvitation(id)
    }

    if (projectId === null) {
      await clearPlace(look, email, keep)
    }
  }

  /**
   * WorkOS keeps a place in the organization for everyone who is invited, and doesn't take it away with the invitation.
   */
  async function clearPlace({ organization }: OrganizationLook, email: string, keep: Keep = noClaim): Promise<void> {
    const organizationId = organization.workosOrganizationId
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

  const isOwn = async ({ organization }: OrganizationLook, id: string) =>
    (await records.findInvitation(id))?.organizationId === organization.organizationId

  /** Only works on an invitation to the organization of the open project. */
  async function holdOwn(
    look: OrganizationLook,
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
  const sendAgain = (look: OrganizationLook, id: string) =>
    holdOwn(look, id, async (invited, keep) => {
      const invitation = await users.getInvitation(id).catch(nullIfMissing)

      if (invitation?.state === "pending") {
        await keep()
        const { expiresAt } = await users.resendInvitation(id)
        await records.prolongInvitation(id, new Date(expiresAt))
      } else {
        // WorkOS only sends an email once more while the invitation works.
        await withdraw(look, invited, keep)
        await send(look, invited, keep)
      }
    }).catch((error: Error) => {
      if (error instanceof HasAccountError) {
        return notBuilt("guestsWithAccount")
      }

      throw error
    })

  const takeBack = (look: OrganizationLook, id: string) =>
    holdOwn(look, id, async (invited, keep) => {
      await withdraw(look, invited, keep)
      await keep()
      await records.deleteInvitation(id)
    })

  async function changeInvited(look: OrganizationLook, id: string, choices: Partial<Choice>): Promise<Response> {
    const invited = await records.findInvitation(id)

    if (invited?.organizationId !== look.organization.organizationId) {
      return refuse(404, NO_INVITATION)
    }

    if (invited.projectId !== null && choices.projectId !== null && isForMembers(choices)) {
      return refuse(409, NOT_FOR_GUESTS)
    }

    if (await records.changeInvitation(id, choices)) {
      return Response.json({})
    }

    return (await isOwn(look, id)) ? refuse(409, INVITATION_BUSY) : refuse(404, NO_INVITATION)
  }

  /** Finds someone who works there, and whether nobody else is an admin. Only counts while no other request changes people. */
  async function findMember(look: OrganizationLook, id: string): Promise<(Member & { isLastAdmin: boolean }) | null> {
    const { members } = await readEveryone(look)
    const member = members.find((other) => other.id === id)
    const hasOtherAdmin = members.some((other) => other.id !== id && other.role === "admin")

    return member ? { ...member, isLastAdmin: member.role === "admin" && !hasOtherAdmin } : null
  }

  async function findGuest({ organization }: OrganizationLook, id: string) {
    const guests = await records.listGuests(organization.organizationId)

    return guests.find((guest) => guest.id === id) ?? null
  }

  async function changeGuest(
    { organization }: OrganizationLook,
    id: string,
    { role, teamIds }: Partial<Choice>
  ): Promise<Response> {
    if (!role || role === "admin" || isForMembers({ teamIds })) {
      return refuse(409, NOT_FOR_GUESTS)
    }

    await records.changeGuest(organization.organizationId, id, role)

    return Response.json({})
  }

  /**
   * They keep the one project until they have their place in the organization, so nothing is lost when WorkOS doesn't
   * answer.
   */
  async function makeMember(
    { organization }: OrganizationLook,
    { id: userId, role }: { id: string; role: Role },
    keep: Keep
  ): Promise<void> {
    await givePlace(workos, { organizationId: organization.workosOrganizationId, userId, role }, keep)
    await keep()
    await records.deleteGuest(organization.organizationId, userId)
  }

  async function change(look: OrganizationLook, id: string, request: Request): Promise<Response> {
    const { data: asked } = organizationPersonChangeSchema.safeParse(await request.json().catch(() => null))

    if (!asked?.role && !asked?.teamIds && asked?.isGuest !== false) {
      return refuse(400, "Choose a role or teams.")
    }

    const { role, teamIds, isGuest } = asked

    if (teamIds) {
      const { teams } = await readOrganizationTeams(records, look)

      if (!teamIds.every((teamId) => teams.some(({ summary }) => summary.id === teamId))) {
        return refuse(409, NO_TEAM)
      }
    }

    if (isInvitation(id)) {
      return changeInvited(look, id, { role, teamIds, projectId: isGuest === false ? null : undefined })
    }

    return holdOrganization(records, look.organization.organizationId, async (keep) => {
      const guest = await findGuest(look, id)

      if (guest && isGuest !== false) {
        return changeGuest(look, id, { role, teamIds })
      }

      if (guest) {
        await makeMember(look, { id, role: role ?? guest.role }, keep)
      }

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
        await records.changeTeamsOf(look.organization.organizationId, member, teamIds)
      }

      return Response.json({})
    })
  }

  async function remove(look: OrganizationLook, id: string): Promise<Response> {
    if (isInvitation(id)) {
      return takeBack(look, id)
    }

    const { organizationId } = look.organization
    const awaited = await attempted(records.listAwaited(organizationId, id))

    const answer = await holdOrganization(records, organizationId, async (keep) => {
      const guest = await findGuest(look, id)

      if (guest) {
        await keep()
        await records.removePerson(look.organization.organizationId, guest)

        return Response.json({})
      }

      const member = await findMember(look, id)

      if (!member) {
        return refuse(404, NO_PERSON)
      }

      if (member.isLastAdmin) {
        return refuse(409, LAST_ADMIN)
      }

      await keep()
      // This alone keeps them out. Their place at WorkOS only matters for the next invitation, which clears it.
      await records.removePerson(look.organization.organizationId, member)
      const left = await attempted(users.deleteOrganizationMembership(member.membershipId))

      if (left instanceof Error) {
        console.error("WorkOS still has someone who was removed.", left)
      }

      return Response.json({})
    })

    if (answer.ok) {
      await endWaits(awaited, look.person)
    }

    return answer
  }

  /** They are removed by now. A run that still waits is up to whoever can approve it. */
  async function endWaits(awaited: readonly AwaitedPlace[] | Error, admin: Reviewer): Promise<void> {
    const ended = awaited instanceof Error ? awaited : await attempted(settleRuns(awaited, admin))

    if (ended instanceof Error) {
      console.error("Runs can still wait for someone who was removed.", ended)
    }
  }

  return { list, invite, sendAgain, change, remove }
}

/** For something new, which no other request can know yet. */
const noClaim: Keep = () => Promise.resolve()

/** WorkOS starts every ID with what it is for. */
const isInvitation = (id: string) => id.startsWith("invitation_")

const isForMembers = ({ role, teamIds }: Partial<Choice>) => role === "admin" || Boolean(teamIds?.length)

const isMe = ({ person }: OrganizationLook, { id }: { id: string }) => id === person.id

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
