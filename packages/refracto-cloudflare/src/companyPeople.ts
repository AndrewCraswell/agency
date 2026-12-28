import type { CompanyPeople, CompanyPerson } from "@better-apps/refracto/review/model"
import { newInvitationsSchema } from "@better-apps/refracto/review/schemas"
import { GenericServerException, NotFoundException, type Invitation, type WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import type { CompanyRecords, Invited } from "./companyRecords.ts"
import { readCompanyTeams, type CompanyLook } from "./companyTeams.ts"
import { notBuilt } from "./notBuilt.ts"
import { nameOf } from "./personName.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import { refuse } from "./sameSite.ts"
import { readRole } from "./workosMembers.ts"

const DAYS_TO_ANSWER = 7

/** Each one is an email, and takes a few requests to WorkOS. */
const MOST_INVITATIONS = 50
const MOST_AT_ONCE = 5

const NO_INVITATION = "This invitation is gone. Someone took it back, or the person has joined."

type Choice = Pick<Invited, "email" | "role" | "teamIds">

export interface CompanyPeopleOptions {
  workos: Pick<WorkOS, "userManagement">
  records: Pick<
    CompanyRecords,
    | "deleteInvitation"
    | "findCompanies"
    | "findInvitation"
    | "findRemoved"
    | "listInvitations"
    | "listTeams"
    | "saveInvitation"
  >
}

/** The people of a company, and who is invited. WorkOS knows them, and sends the emails. */
export function companyPeople({ workos, records }: CompanyPeopleOptions) {
  const { userManagement: users } = workos

  /** Everyone who works there now. */
  async function readMembers({ company }: CompanyLook) {
    const organizationId = company.workosOrganizationId

    const [memberships, accounts] = await Promise.all([
      users.listOrganizationMemberships({ organizationId, statuses: ["active"] }).then((list) => list.autoPagination()),
      users.listUsers({ organizationId }).then((list) => list.autoPagination())
    ])

    const accountOf = new Map(accounts.map((account) => [account.id, account]))

    const members = memberships.flatMap((membership) => {
      const account = accountOf.get(membership.userId)

      return account
        ? [{ id: account.id, name: nameOf(account), email: account.email, role: readRole(membership) }]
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
      .map((member): CompanyPerson => ({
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
      return refuse(409, "One of these teams is gone. Choose the teams again.")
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
  async function send(look: CompanyLook, choice: Choice): Promise<void> {
    const { company, person } = look

    const ask = () =>
      users.sendInvitation({
        email: choice.email,
        organizationId: company.workosOrganizationId,
        roleSlug: choice.role,
        inviterUserId: person.id,
        expiresInDays: DAYS_TO_ANSWER
      })

    const invitation = await ask().catch(async (error: Error) => {
      if (!(error instanceof GenericServerException) || error.code !== "email_already_invited_to_organization") {
        throw error
      }

      // Refracto lost track of that one, so nobody could answer it.
      await withdraw(look, choice.email)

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
  async function withdraw({ company }: CompanyLook, email: string): Promise<void> {
    const organizationId = company.workosOrganizationId
    const sent = await users.listInvitations({ organizationId, email })

    for (const { id, state } of sent.data) {
      if (state === "pending") {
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
        await users.deleteOrganizationMembership(id)
      }
    }
  }

  async function findOwn({ company }: CompanyLook, id: string): Promise<Invited | null> {
    const invited = await records.findInvitation(id)

    return invited?.organizationId === company.organizationId ? invited : null
  }

  /** Gives the person the whole time to answer again. */
  async function sendAgain(look: CompanyLook, id: string): Promise<Response> {
    const invited = await findOwn(look, id)

    if (!invited) {
      return refuse(404, NO_INVITATION)
    }

    const invitation = await users.getInvitation(id).catch(nullIfMissing)

    if (invitation?.state === "pending") {
      const { expiresAt } = await users.resendInvitation(id)
      await records.saveInvitation({ ...invited, expiresAt: new Date(expiresAt) })
    } else {
      // WorkOS only sends an email once more while the invitation works.
      await withdraw(look, invited.email)
      await send(look, invited)
    }

    return Response.json({})
  }

  /** Returns null when this isn't an invitation. */
  async function takeBack(look: CompanyLook, id: string): Promise<Response | null> {
    if (!id.startsWith("invitation_")) {
      return null
    }

    const invited = await findOwn(look, id)

    if (!invited) {
      return refuse(404, NO_INVITATION)
    }

    await withdraw(look, invited.email)
    await records.deleteInvitation(id)

    return Response.json({})
  }

  return { list, invite, sendAgain, takeBack }
}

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
