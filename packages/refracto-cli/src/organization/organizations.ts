import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { uniq } from "es-toolkit"
import { z } from "zod"
import type { NEW_PEOPLE_ROLES } from "../commands/sharedArguments.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { openAccount, type DashboardAccount } from "../project/openAccount.ts"
import { quoteName, repeatProject } from "../repeatOption.ts"
import { saveChange, type Changed } from "../saveChange.ts"
import { drawGroups } from "../screens/drawGroups.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import { openOrganization, ROLE_NAMES, type OrganizationDetails } from "./openOrganization.ts"
import { loadEverything, type JsonFlag } from "./projects.ts"
import { changeTeams, type TeamFlags } from "./teams.ts"

const optionsSchema = z.object({
  /** Null without one. */
  invitation: z
    .discriminatedUnion("state", [
      z.object({ state: z.literal("open"), organization: z.string(), project: z.string().nullable() }),
      z.object({ state: z.literal("forSomeoneElse"), organization: z.string() }),
      z.object({ state: z.literal("expired") })
    ])
    .nullable(),
  /** Those that someone can join by themselves, because of their email address. */
  organizations: z.array(z.object({ id: z.string(), name: z.string(), peopleCount: z.number() }))
})

const OPTIONS = "/api/new-organization"

/** Lists where someone is already, and where they can join. */
export async function listOrganizations({ json = false }: JsonFlag, keys = systemKeys): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const account = await openAccount(keys)
    const [own, options] = await Promise.all([loadEverything(account), account.read(OPTIONS, optionsSchema)])

    return { own, open: options.organizations }
  }

  const { own, open } = await whileAsking("Getting the organizations", terminal, output, load())

  const organizations = own.map(({ id, name, teams, projects }) => ({
    id,
    name,
    projectCount: uniq([...projects, ...teams.flatMap((team) => team.projects)].map((project) => project.id)).length
  }))

  if (json) {
    printJson({ organizations, canJoin: open })

    return
  }

  const [first] = open

  const groups = [
    {
      name: open.length > 0 ? "Yours" : "",
      rows: organizations.map(({ id, name, projectCount }) => ({
        name: firstLine(name ?? id),
        details: [plural(projectCount, "project")]
      }))
    },
    {
      name: "You can join",
      rows: open.map(({ name, peopleCount }) => ({
        name: firstLine(name),
        details: [plural(peopleCount, "person", "people")]
      }))
    }
  ].filter(({ rows }) => rows.length > 0)

  const view = {
    title: "Organizations",
    groups,
    empty: "You aren't in an organization yet",
    next: first
      ? [{ command: `refracto organizations join ${quoteName(first.name)}`, reason: "Join it" }]
      : [{ command: "refracto organizations create <name>", reason: "Create one" }]
  }

  print(drawGroups(own.length > 0 && !first ? { ...view, next: [] } : view, terminal))
}

/** Creates an organization, with the person as its first admin. */
export async function createOrganization(name: string, { json }: JsonFlag, keys = systemKeys): Promise<void> {
  const chosen = name.trim()

  if (chosen === "") {
    throw new CommandError("Enter a name for the organization.", { code: "valueNeeded" })
  }

  await saveChange({ json }, async () => {
    const { ask } = await openAccount(keys)
    const response = await ask("/api/organizations", { method: "POST", body: { name: chosen } })
    const { organizationId: id } = z.object({ organizationId: z.string() }).parse(await response.json())

    return {
      answer: { organization: { id, name: chosen } },
      view: {
        title: `Created ${firstLine(chosen)}`,
        items: [],
        next: [
          {
            command: `refracto projects create --organization ${quoteName(chosen)} --open-to everyone`,
            reason: "Create its first project"
          }
        ]
      }
    }
  })
}

/** Joins an organization that is open to the person's email address, or accepts an invitation. */
export async function joinOrganization(
  target: string | undefined,
  { json }: JsonFlag,
  keys = systemKeys
): Promise<void> {
  await saveChange({ json }, async () => {
    const account = await openAccount(keys)
    const token = target === undefined ? null : readInvitation(target)

    return token === null ? joinOpen(account, target) : acceptInvitation(account, token)
  })
}

async function joinOpen({ ask, read }: DashboardAccount, name: string | undefined): Promise<Changed<JoinAnswer>> {
  const { organizations } = await read(OPTIONS, optionsSchema)
  const wanted = name?.toLowerCase()

  const found = organizations.filter(
    (one) => wanted === undefined || one.id === name || one.name.toLowerCase() === wanted
  )

  const [first] = found

  if (!first) {
    const names = organizations.map((one) => firstLine(one.name))
    const [closest] = name === undefined ? [] : findClosestNames(name, names)

    throw new CommandError(
      [
        name === undefined
          ? "There is no organization that you can join with your email address. Use the link from an invitation."
          : `There is no organization called ${name} that you can join.`,
        closest === undefined ? "" : `Did you mean ${closest}?`
      ]
        .filter(Boolean)
        .join(" "),
      { code: "notAllowed", next: "refracto organizations" }
    )
  }

  if (found.length > 1) {
    const list = found.map(({ id, name: other }) => `${id}  ${firstLine(other)}`).join("\n")

    throw new CommandError(`You can join several organizations. Name one:\n${list}`, { code: "choiceNeeded" })
  }

  await ask(`/api/organizations/${encodeURIComponent(first.id)}/join`, { method: "POST" })

  return describeJoined({ organization: first.name, project: null })
}

async function acceptInvitation({ ask, read }: DashboardAccount, token: string): Promise<Changed<JoinAnswer>> {
  const { invitation } = await read(
    `${OPTIONS}?${new URLSearchParams({ invitation: token }).toString()}`,
    optionsSchema
  )

  if (invitation?.state === "forSomeoneElse") {
    throw new CommandError(
      `This invitation to ${firstLine(invitation.organization)} went to another email address than the one you signed in with.`,
      { code: "notAllowed", next: "refracto whoami", nextReason: "See who is signed in" }
    )
  }

  if (invitation?.state !== "open") {
    throw new CommandError("This invitation has ended. Ask for a new one.", { code: "invitationEnded" })
  }

  await ask(`/api/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" })

  return describeJoined({ organization: invitation.organization, project: invitation.project })
}

interface JoinAnswer {
  organization: string
  /** The only project that a guest can open. */
  project: string | null
}

const describeJoined = (answer: JoinAnswer): Changed<JoinAnswer> => ({
  answer,
  view: {
    title:
      answer.project === null
        ? `You are in ${firstLine(answer.organization)} now`
        : `You can open ${firstLine(answer.project)} now`,
    items: [],
    next: [{ command: "refracto projects", reason: "See the projects" }]
  }
})

/** Returns the secret of an invitation from the link in the email. Returns null for a name. */
function readInvitation(target: string): string | null {
  if (!/^https?:\/\//i.test(target)) {
    return null
  }

  const { searchParams } = URL.canParse(target) ? new URL(target) : { searchParams: new URLSearchParams() }
  const token = searchParams.get("invitation_token") ?? searchParams.get("invitation")

  if (!token) {
    throw new CommandError("This isn't the link of an invitation. Copy the whole link from the email.", {
      code: "invalidOption"
    })
  }

  return token
}

/** Shows what holds for everyone in an organization. */
export async function showOrganization({ json = false, project }: TeamFlags, keys = systemKeys): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)
  const load = async () => (await openOrganization(project, keys)).readDetails()
  const organization = await whileAsking("Getting the organization", terminal, output, load())

  if (json) {
    printJson(describeOrganization(organization))

    return
  }

  const { name, domains, newPeopleRole } = organization

  const rows = [
    { name: "New people join as", details: [ROLE_NAMES[newPeopleRole]] },
    { name: "Domains", details: [domains.map((domain) => domain.name).join(", ") || "None"], isWhole: true }
  ]

  const view = {
    title: firstLine(name),
    groups: [{ name: "", rows }],
    empty: "",
    next: [{ command: `refracto domains${repeatProject(project)}`, reason: "See who can join by themselves" }]
  }

  print(drawGroups(view, terminal))
}

interface EditFlags extends TeamFlags {
  name?: string | undefined
  /** What the people can do who join by themselves from now on. */
  newPeople?: (typeof NEW_PEOPLE_ROLES)[number] | undefined
}

export async function editOrganization({ name, newPeople, ...flags }: EditFlags, keys = systemKeys): Promise<void> {
  if (name === undefined && newPeople === undefined) {
    throw new CommandError("Say what to change: --name, or --new-people.", { code: "valueNeeded" })
  }

  if (name?.trim() === "") {
    throw new CommandError("Enter a name for the organization.", { code: "valueNeeded" })
  }

  await changeTeams(flags, keys, async ({ change, readDetails }) => {
    await change("organization", { method: "PATCH", body: { name: name?.trim(), newPeopleRole: newPeople } })
    const changed = await readDetails()

    return {
      answer: describeOrganization(changed),
      view: {
        title: `Changed ${firstLine(changed.name)}`,
        items: [{ name: "New people join as", detail: ROLE_NAMES[changed.newPeopleRole] }],
        next: []
      }
    }
  })
}

/** The README explains every field. */
const describeOrganization = ({ id, name, newPeopleRole, domains }: OrganizationDetails) => ({
  id,
  name,
  newPeopleRole,
  domains: domains.map((domain) => domain.name)
})
