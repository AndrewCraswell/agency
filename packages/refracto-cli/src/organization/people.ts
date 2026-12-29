import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { z } from "zod"
import type { Role } from "../commands/sharedArguments.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { quoteName, repeatProject } from "../repeatOption.ts"
import { confirmChange, type ConfirmFlags } from "../saveChange.ts"
import { drawGroups, type RowGroup } from "../screens/drawGroups.ts"
import type { QuestionView } from "../screens/drawQuestion.ts"
import type { Row } from "../screens/drawRows.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import {
  findPerson,
  findTeams,
  nameOf,
  openOrganization,
  ROLE_NAMES,
  type Organization,
  type Person,
  type VisiblePeople
} from "./openOrganization.ts"
import { changeTeams, type TeamFlags } from "./teams.ts"

const DAY_MS = 86_400_000

interface AccessFlags extends TeamFlags {
  role?: Role | undefined
  /** The names of teams, with commas in between. */
  teams?: string | undefined
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists who is in the organization, its guests, and who was invited. */
export async function listPeople(
  { json = false, project, find: text }: TeamFlags & { find?: string | undefined },
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const organization = await openOrganization(project, keys)
    const everyone = await organization.tryListPeople()

    return everyone ? { everyone } : { visible: await organization.findPeople(text ?? ""), ...organization.project }
  }

  const loaded = await whileAsking("Getting the people", terminal, output, load())

  if (!loaded.everyone) {
    return showVisible(loaded.visible, { title: firstLine(loaded.name), json, terminal })
  }

  const { organization, people: all, canChange } = loaded.everyone
  const wanted = text?.toLowerCase() ?? ""
  const people = all.filter(({ name, email }) => `${name ?? ""} ${email ?? ""}`.toLowerCase().includes(wanted))

  if (json) {
    printJson({ organization, people: people.map(describePerson) })

    return
  }

  const groupOf = (state: PersonState, name: string): RowGroup[] => {
    const members = people.filter((person) => findState(person) === state)

    return members.length > 0 ? [{ name, rows: members.map((person) => describeRow(person, now())) }] : []
  }

  const view = {
    title: firstLine(organization),
    groups: [...groupOf("invited", "Invited"), ...groupOf("member", "People"), ...groupOf("guest", "Guests")],
    empty: "Nobody like this",
    next: canChange
      ? [{ command: `refracto people invite <email>${repeatProject(project)}`, reason: "Invite someone" }]
      : []
  }

  print(drawGroups(view, terminal))
}

/** Shows a guest who else can open the project. */
function showVisible(
  { people, count }: VisiblePeople,
  { title, json, terminal }: { title: string; json: boolean; terminal: Terminal }
): void {
  if (json) {
    return printJson({ organization: null, people })
  }

  const rows = people.map(({ name, email }) => ({ name: firstLine(name), details: [firstLine(email ?? "")] }))

  const view = {
    title,
    // The dashboard only sends the first ones.
    right: count > people.length ? `${people.length} of ${count}` : "",
    groups: rows.length > 0 ? [{ name: "Can open this project", rows }] : [],
    empty: "Nobody like this",
    next: []
  }

  print(drawGroups(view, terminal))
}

/** Invites people by email. Someone who was invited before gets the email again. */
export async function invitePeople(
  emails: readonly string[],
  { role, teams, guest = false, ...flags }: AccessFlags & { guest?: boolean },
  keys = systemKeys
): Promise<void> {
  if (emails.length === 0) {
    throw new CommandError("Name the email address of each person to invite.", { code: "namesNeeded" })
  }

  const wrong = emails.find((email) => !z.email().safeParse(email).success)

  if (wrong !== undefined) {
    throw new CommandError(`${wrong} isn't an email address.`, { code: "unexpectedName" })
  }

  if (guest && (role === "admin" || teams !== undefined)) {
    throw new CommandError("A guest can't be an admin or in a team.", { code: "invalidOption" })
  }

  await changeTeams(flags, keys, async (organization) => {
    const { people } = await organization.listPeople()
    const addresses = [...new Set(emails.map((email) => email.toLowerCase()))]

    const known = addresses.flatMap((email) => people.find((person) => person.email?.toLowerCase() === email) ?? [])
    const member = known.find((person) => person.expiresAt === null)

    if (member) {
      throw new CommandError(`${firstLine(nameOf(member))} is in the organization already.`, {
        code: "invalidOption",
        next: `refracto people edit ${member.email}`
      })
    }

    const [first] = known

    // Their role and teams stay as they were, so another choice here would get lost.
    if (first && (role ?? teams ?? (guest || undefined)) !== undefined) {
      throw new CommandError(
        `${first.email} was invited before. Change their role or teams with refracto people edit.`,
        {
          code: "invalidOption",
          next: `refracto people edit ${first.email}`
        }
      )
    }

    const fresh = addresses.filter((email) => !known.some((person) => person.email?.toLowerCase() === email))

    if (fresh.length > 0) {
      await organization.change("organization/people", {
        method: "POST",
        body: {
          emails: fresh,
          role: role ?? "reviewer",
          teamIds: await findTeamIds(organization, teams),
          projectId: guest ? organization.project.id : null
        }
      })
    }

    for (const { id } of known) {
      await organization.change(`organization/people/${encodeURIComponent(id)}/invitation`, { method: "POST" })
    }

    return {
      answer: { invited: fresh, sentAgain: known.map(({ email }) => email) },
      view: {
        title: `Invited ${plural(addresses.length, "person", "people")}`,
        items: [
          ...fresh.map((name) => ({ name, detail: "" })),
          ...known.map((person) => ({ name: nameOf(person), detail: "Sent again" }))
        ],
        next: []
      }
    }
  })
}

/** Changes what someone can do, their teams, or makes a guest a member. */
export async function editPerson(
  name: string,
  { role, teams, member = false, ...flags }: AccessFlags & { member?: boolean },
  keys = systemKeys
): Promise<void> {
  if (role === undefined && teams === undefined && !member) {
    throw new CommandError("Say what to change: --role, --teams, or --member.", { code: "valueNeeded" })
  }

  await changeTeams(flags, keys, async (organization) => {
    const person = findPerson((await organization.listPeople()).people, name)

    if (person.guestOf && !member && (role === "admin" || teams !== undefined)) {
      throw new CommandError("A guest can't be an admin or in a team. Add --member to make them a member.", {
        code: "invalidOption"
      })
    }

    if (member && !person.guestOf) {
      throw new CommandError(`${firstLine(nameOf(person))} is a member already.`, { code: "invalidOption" })
    }

    const teamIds = teams === undefined ? undefined : await findTeamIds(organization, teams)

    await organization.change(`organization/people/${encodeURIComponent(person.id)}`, {
      method: "PATCH",
      body: { role, teamIds, isGuest: member ? false : undefined }
    })

    const changed = findPerson((await organization.listPeople()).people, person.id)

    return {
      answer: { person: describePerson(changed) },
      view: {
        title: `Changed ${firstLine(nameOf(changed))}`,
        items: [
          { name: "Role", detail: ROLE_NAMES[changed.role] },
          ...(changed.guestOf ? [] : [{ name: "Teams", detail: listTeamNames(changed) || "None" }])
        ],
        next: []
      }
    }
  })
}

/** Takes someone out of the organization, or takes their invitation back. */
export async function removePerson(
  name: string,
  { project, ...flags }: ConfirmFlags & TeamFlags,
  keys = systemKeys
): Promise<number> {
  return confirmChange(flags, async () => {
    const { change, listPeople: readPeople } = await openOrganization(project, keys)
    const { organization, people } = await readPeople()
    const person = findPerson(people, name)
    const wasInvited = findState(person) === "invited"
    const shown = firstLine(nameOf(person))

    return {
      // Someone who was only invited loses nothing yet.
      question: wasInvited ? null : askToRemove(person, firstLine(organization)),
      async save() {
        await change(`organization/people/${encodeURIComponent(person.id)}`, { method: "DELETE" })

        return {
          answer: { removed: describePerson(person) },
          view: {
            title: wasInvited ? `Took back the invitation of ${shown}` : `Removed ${shown} from the organization`,
            items: [],
            next: person.email
              ? [
                  {
                    command: `refracto people invite ${quoteName(person.email)}${repeatProject(project)}`,
                    reason: "Invite them again"
                  }
                ]
              : []
          }
        }
      }
    }
  })
}

function askToRemove(person: Person, organization: string): QuestionView {
  const name = firstLine(nameOf(person))
  const email = person.name && person.email ? ` (${firstLine(person.email)})` : ""
  const place = person.guestOf ? firstLine(person.guestOf.name) : organization

  return {
    title: `Remove ${name}${email} from ${place}?`,
    detail: person.guestOf
      ? `${name} can't open ${place} anymore. What ${name} approved stays approved.`
      : `${name} can't open its projects anymore, and leaves its teams. What ${name} approved stays approved.`,
    action: "Remove"
  }
}

type PersonState = "guest" | "invited" | "member"

function findState({ expiresAt, guestOf }: Person): PersonState {
  if (expiresAt !== null) {
    return "invited"
  }

  return guestOf ? "guest" : "member"
}

async function findTeamIds({ listTeams }: Organization, names: string | undefined): Promise<readonly string[]> {
  if (names === undefined) {
    return []
  }

  return findTeams((await listTeams()).teams, names).map(({ id }) => id)
}

/** The README explains every field. */
function describePerson(person: Person) {
  const { id, name, email, role, teams, guestOf, joinedAt, expiresAt } = person

  return { id, name, email, state: findState(person), role, teams, guestOf, joinedAt, invitationEndsAt: expiresAt }
}

const listTeamNames = ({ teams }: Person) => teams.map(({ name }) => firstLine(name)).join(", ")

function describeRow(person: Person, now: Date): Row {
  const { name, email, role, guestOf, expiresAt } = person
  const days = expiresAt === null ? null : Math.ceil((Date.parse(expiresAt) - now.getTime()) / DAY_MS)

  return {
    name: firstLine(nameOf(person)),
    details: [
      name === null ? "" : (email ?? ""),
      ROLE_NAMES[role],
      guestOf ? `Only ${firstLine(guestOf.name)}` : listTeamNames(person)
    ],
    marks: days === null ? [] : [describeEnd(days)]
  }
}

function describeEnd(days: number): NonNullable<Row["marks"]>[number] {
  return days <= 0 ? { label: "Expired", tone: "changed" } : { label: `Ends in ${plural(days, "day")}`, tone: "dim" }
}
