import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { uniqBy } from "es-toolkit"
import type { OpensTo } from "../commands/sharedArguments.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { quoteName, repeatProject } from "../repeatOption.ts"
import { confirmChange, saveChange, type Changed, type ConfirmFlags } from "../saveChange.ts"
import { drawGroups } from "../screens/drawGroups.ts"
import type { Row } from "../screens/drawRows.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import {
  findPerson,
  findTeam,
  nameOf,
  openOrganization,
  ROLE_NAMES,
  type Organization,
  type Person,
  type Team,
  type TeamDetails
} from "./openOrganization.ts"

export interface TeamFlags {
  json?: boolean
  project?: string | undefined
}

/** Lists the teams of the organization that the person can see. */
export async function listTeams(
  { json = false, project, find: text }: TeamFlags & { find?: string | undefined },
  keys = systemKeys
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  const load = async () => (await openOrganization(project, keys)).listTeams()
  const { organization, teams: all } = await whileAsking("Getting the teams", terminal, output, load())
  const wanted = text?.toLowerCase() ?? ""
  const teams = all.filter(({ name }) => name.toLowerCase().includes(wanted))

  if (json) {
    printJson({ organization, teams: teams.map(describeTeam) })

    return
  }

  const [first] = teams
  const place = repeatProject(project)

  const view = {
    title: firstLine(organization),
    groups: first ? [{ name: "", rows: teams.map(describeRow) }] : [],
    empty: all.length === 0 ? "No teams yet" : "No teams like this",
    next: first
      ? [{ command: `refracto teams show ${quoteName(first.name)}${place}`, reason: "See its people and projects" }]
      : []
  }

  print(drawGroups(view, terminal))
}

/** Shows who is in a team, and what it can open. */
export async function showTeam(name: string, { json = false, project }: TeamFlags, keys = systemKeys): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const organization = await openOrganization(project, keys)
    const { teams } = await organization.listTeams()

    return organization.readTeam(findTeam(teams, name).id)
  }

  const team = await whileAsking("Getting the team", terminal, output, load())

  if (json) {
    printJson(describeTeamDetails(team))

    return
  }

  const people = team.people.map(({ person, role }): Row => ({
    name: firstLine(nameOf(person)),
    details: [person.email ?? "", ROLE_NAMES[role]]
  }))

  const projects = team.projects.map(({ name: called, repository, folder, isOnlyHere }): Row => ({
    name: firstLine(called),
    details: [firstLine([repository, folder].filter(Boolean).join("/"))],
    marks: isOnlyHere ? [{ label: "Only this team", tone: "dim" }] : []
  }))

  const view = {
    title: firstLine(team.name),
    right: firstLine(team.organization),
    groups: [
      { name: "People", rows: people, empty: "Nobody yet" },
      {
        name: team.hasAllProjects ? "Every project, also new ones" : "Projects",
        rows: projects,
        empty: "None yet"
      }
    ],
    empty: "",
    next: team.canChange
      ? [
          {
            command: `refracto teams add ${quoteName(team.name)} <people>${repeatProject(project)}`,
            reason: "Add people"
          }
        ]
      : []
  }

  print(drawGroups(view, terminal))
}

export async function createTeam(name: string, flags: TeamFlags, keys = systemKeys): Promise<void> {
  const text = checkName(name)

  await changeTeams(flags, keys, async (organization, place) => {
    await organization.change("teams", { method: "POST", body: { name: text, personIds: [], projectIds: [] } })
    const team = await findChanged(organization, text)

    return {
      answer: { team: { id: team.id, name: team.name } },
      view: {
        title: `Created the team ${firstLine(team.name)}`,
        items: [],
        next: [{ command: `refracto teams add ${quoteName(team.name)} <people>${place}`, reason: "Add people" }]
      }
    }
  })
}

export async function renameTeam(name: string, newName: string, flags: TeamFlags, keys = systemKeys): Promise<void> {
  const text = checkName(newName)

  await changeTeams(flags, keys, async (organization) => {
    const team = findTeam((await organization.listTeams()).teams, name)
    await organization.change(`teams/${encodeURIComponent(team.id)}`, { method: "PATCH", body: { name: text } })

    return {
      answer: { team: { id: team.id, name: text } },
      view: { title: `Renamed the team ${firstLine(team.name)} to ${firstLine(text)}`, items: [], next: [] }
    }
  })
}

/** Deletes a team. When only its people could open some projects, someone has to say who can open those then. */
export async function deleteTeam(
  name: string,
  { opensTo, project, ...flags }: ConfirmFlags & TeamFlags & { opensTo?: OpensTo | undefined },
  keys = systemKeys
): Promise<number> {
  return confirmChange(flags, async () => {
    const { change, listTeams: readTeams, readTeam } = await openOrganization(project, keys)
    const { id } = findTeam((await readTeams()).teams, name)
    const team = await readTeam(id)
    const alone = team.projects.filter(({ isOnlyHere }) => isOnlyHere).map((other) => firstLine(other.name))
    const audience = opensTo === "everyone" ? `everyone in ${firstLine(team.organization)}` : "only admins"

    if (alone.length > 0 && !opensTo) {
      throw new CommandError(
        `Only this team can open ${alone.join(", ")}. Choose who can open that then: --open-to admins or --open-to everyone.`,
        {
          code: "choiceNeeded",
          next: `refracto teams delete ${quoteName(team.name)} --open-to admins${repeatProject(project)}`,
          nextReason: "Keep it to admins"
        }
      )
    }

    return {
      question: {
        title: `Delete the team ${firstLine(team.name)} from ${firstLine(team.organization)}?`,
        detail:
          alone.length > 0 ? `After that, ${audience} can open ${alone.join(", ")}.` : "Its people and projects stay.",
        action: "Delete"
      },
      async save() {
        await change(`teams/${encodeURIComponent(id)}`, { method: "DELETE", body: { opensTo: opensTo ?? "admins" } })

        return {
          answer: { deleted: { id, name: team.name } },
          view: { title: `Deleted the team ${firstLine(team.name)}`, items: [], next: [] }
        }
      }
    }
  })
}

export async function addToTeam(
  name: string,
  names: readonly string[],
  flags: TeamFlags,
  keys = systemKeys
): Promise<void> {
  await changeTeams(flags, keys, async (organization) => {
    const { team, people } = await findBoth(organization, name, names)
    const outsider = people.find(({ expiresAt, guestOf }) => guestOf !== null || expiresAt !== null)

    if (outsider) {
      throw new CommandError(
        outsider.expiresAt === null
          ? `${firstLine(nameOf(outsider))} is a guest, and guests can't be in a team.`
          : `${firstLine(nameOf(outsider))} hasn't accepted the invitation yet. Choose their teams with refracto people edit.`,
        { code: "invalidOption" }
      )
    }

    await organization.change(`teams/${encodeURIComponent(team.id)}/people`, {
      method: "POST",
      body: { personIds: people.map(({ id }) => id) }
    })

    return describePeopleChange("Added", "to", team, people)
  })
}

export async function removeFromTeam(
  name: string,
  names: readonly string[],
  flags: TeamFlags,
  keys = systemKeys
): Promise<void> {
  await changeTeams(flags, keys, async (organization) => {
    const { team, people } = await findBoth(organization, name, names)
    const missing = people.find(({ teams }) => !teams.some(({ id }) => id === team.id))

    if (missing) {
      throw new CommandError(`${firstLine(nameOf(missing))} isn't in the team ${firstLine(team.name)}.`, {
        code: "personNotFound",
        next: `refracto teams show ${quoteName(team.name)}`
      })
    }

    // The server takes out one at a time.
    for (const { id } of people) {
      await organization.change(`teams/${encodeURIComponent(team.id)}/people/${encodeURIComponent(id)}`, {
        method: "DELETE"
      })
    }

    return describePeopleChange("Took", "out of", team, people)
  })
}

/** Changes something in an organization, and says what. */
export const changeTeams = <Answer>(
  { json, project }: TeamFlags,
  keys: typeof systemKeys,
  work: (organization: Organization, place: string) => Promise<Changed<Answer>>
): Promise<void> =>
  saveChange({ json }, async () => work(await openOrganization(project, keys), repeatProject(project)))

/** Finds the team and everyone before anything changes, so that a typing mistake changes nothing. */
async function findBoth({ listTeams: readTeams, listPeople }: Organization, name: string, names: readonly string[]) {
  if (names.length === 0) {
    throw new CommandError("Name the people, by email address or name.", {
      code: "namesNeeded",
      next: "refracto people"
    })
  }

  const [{ teams }, { people }] = await Promise.all([readTeams(), listPeople()])

  return {
    team: findTeam(teams, name),
    people: uniqBy(
      names.map((wanted) => findPerson(people, wanted)),
      ({ id }) => id
    )
  }
}

async function findChanged({ listTeams: read }: Organization, name: string): Promise<Team> {
  return findTeam((await read()).teams, name)
}

function describePeopleChange(verb: string, place: string, team: Team, people: readonly Person[]) {
  return {
    answer: {
      team: { id: team.id, name: team.name },
      people: people.map(({ id, name, email }) => ({ id, name, email }))
    },
    view: {
      title: `${verb} ${plural(people.length, "person", "people")} ${place} ${firstLine(team.name)}`,
      items: people.map((person) => ({
        name: firstLine(nameOf(person)),
        detail: person.name ? (person.email ?? "") : ""
      })),
      next: []
    }
  }
}

function checkName(name: string): string {
  const text = name.trim()

  if (text === "") {
    throw new CommandError("Enter a name for the team.", { code: "valueNeeded" })
  }

  return text
}

/** The README explains every field. */
const describeTeam = ({ id, name, isMine, peopleCount, projectCount }: Team) => ({
  id,
  name,
  mine: isMine,
  peopleCount,
  projectCount,
  allProjects: projectCount === null
})

function describeTeamDetails({ id, name, organization, isMine, people, hasAllProjects, projects }: TeamDetails) {
  return {
    id,
    name,
    organization,
    mine: isMine,
    people: people.map(({ person, role }) => ({ id: person.id, name: person.name, email: person.email, role })),
    allProjects: hasAllProjects,
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      repository: project.repository,
      folder: project.folder,
      onlyHere: project.isOnlyHere
    }))
  }
}

const describeRow = ({ name, isMine, peopleCount, projectCount }: Team): Row => ({
  name: firstLine(name),
  details: [
    plural(peopleCount, "person", "people"),
    projectCount === null ? "every project" : plural(projectCount, "project")
  ],
  marks: isMine ? [{ label: "Yours", tone: "new" }] : []
})
