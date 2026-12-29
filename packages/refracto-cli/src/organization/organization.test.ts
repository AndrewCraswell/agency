import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { prepareProject } from "../fixtures/dashboard.ts"
import { createOrganization } from "../fixtures/organization.ts"
import { otherTerminals } from "../fixtures/terminals.ts"
import { openKeyboard } from "../terminal/keyboard.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { editPerson, invitePeople, listPeople, removePerson } from "./people.ts"
import { addToTeam, createTeam, deleteTeam, listTeams, removeFromTeam, renameTeam, showTeam } from "./teams.ts"

// Tests have no keyboard and no terminal.
vi.mock("../terminal/keyboard.ts", { spy: true })

vi.mock("../terminal/readTerminal.ts", { spy: true })

const now = () => new Date("2026-03-02T12:00:00Z")

async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const { source, state } = createOrganization()
  dashboard.source = source

  const read = async (command: () => Promise<number | void>) => {
    clearOutput()
    await command()

    const text = readOutput()

    return text.startsWith("{") ? text : text.replaceAll(/ {2,}/g, " | ")
  }

  return { dashboard, keys, parts: { keys, now }, read, state }
}

/** Presses these keys in a terminal. */
function answer(...pressed: string[]) {
  const { stdin, stdout } = process
  const before = { stdin: stdin.isTTY, stdout: stdout.isTTY }
  stdin.isTTY = true
  stdout.isTTY = true

  onTestFinished(() => {
    stdin.isTTY = before.stdin
    stdout.isTTY = before.stdout
    vi.mocked(readTerminal).mockReset()
  })

  vi.mocked(readTerminal).mockResolvedValue(otherTerminals.noColor)

  vi.mocked(openKeyboard).mockReturnValue({
    read: async () => pressed.shift() ?? "escape",
    startOver: () => undefined,
    close: () => undefined
  })
}

const changesOf = ({ requests }: { requests: readonly string[] }) =>
  requests.filter((request) => !request.startsWith("GET"))

it("lists the teams, and finds one by its name", async () => {
  const { keys, read } = await prepare()

  const text = await read(() => listTeams({}, keys))

  expect(text).toContain("Contoso")
  expect(text).toContain("Design | 1 person | 1 project | Yours")
  expect(text).toContain("Web platform | 0 people | every project")
  expect(await read(() => listTeams({ find: "none" }, keys))).toContain("No teams like this")

  expect(JSON.parse(await read(() => listTeams({ find: "web", json: true }, keys)))).toEqual({
    organization: "Contoso",
    teams: [{ id: "team-2", name: "Web platform", mine: false, peopleCount: 0, projectCount: null, allProjects: true }]
  })
})

it("shows who is in a team and what only it can open", async () => {
  const { keys, read } = await prepare()

  const text = await read(() => showTeam("design", {}, keys))

  expect(text).toContain("Alex Kim | alex@contoso.com | Admin")
  expect(text).toContain("Shop | contoso/shop/packages/web | Only this team")
  expect(await read(() => showTeam("web platform", {}, keys))).toContain("Every project, also new ones")

  await expect(showTeam("Desing", {}, keys)).rejects.toMatchObject({
    code: "teamNotFound",
    message: "There is no team called Desing, or you can't see it. Did you mean Design?"
  })
})

it("creates, renames, and deletes a team", async () => {
  const { keys, read, state } = await prepare()

  expect(await read(() => createTeam("Mobile apps", {}, keys))).toContain('refracto teams add "Mobile apps" <people>')
  expect(await read(() => renameTeam("mobile apps", "Apps", {}, keys))).toContain(
    "Renamed the team Mobile apps to Apps"
  )
  expect(state.teams.map(({ name }) => name)).toEqual(["Design", "Web platform", "Apps"])

  const answer = JSON.parse(await read(() => deleteTeam("Apps", { json: true, yes: true }, keys)))
  expect(answer).toEqual({ deleted: { id: "team-3", name: "Apps" } })
  expect(state.teams.map(({ name }) => name)).toEqual(["Design", "Web platform"])
})

it("asks who can open the projects that only the deleted team had", async () => {
  const { dashboard, keys, read, state } = await prepare()

  await expect(deleteTeam("Design", {}, keys)).rejects.toMatchObject({
    code: "choiceNeeded",
    message: expect.stringContaining("Only this team can open Shop."),
    next: "refracto teams delete Design --open-to admins"
  })

  expect(changesOf(dashboard)).toEqual([])

  await read(() => deleteTeam("Design", { opensTo: "everyone", yes: true }, keys))
  expect(state.opensTo).toBe("everyone")
})

it("adds people to a team by address or name, and takes them out", async () => {
  const { keys, read, state } = await prepare()
  const teamsOf = (id: string) => state.people.find((person) => person.id === id)?.teams.map(({ name }) => name)

  const added = await read(() => addToTeam("Design", ["Lydia Bauer", "MONA@contoso.com", "lydia"], {}, keys))

  expect(added).toContain("Added 2 people to Design")
  expect(added).toContain("Mona Kane | mona@contoso.com")
  expect(teamsOf("mona")).toEqual(["Design"])

  expect(await read(() => removeFromTeam("Design", ["mona@contoso.com"], {}, keys))).toContain(
    "Took 1 person out of Design"
  )

  expect(teamsOf("mona")).toEqual([])
})

it.each([
  { names: ["lydia@contoso.com", "nobody@contoso.com"], code: "personNotFound", message: "isn't in the organization" },
  { names: ["Mona Kane"], code: "personNotFound", message: "Several people are called Mona Kane" },
  { names: ["Kim Lee"], code: "invalidOption", message: "guests can't be in a team" },
  { names: ["sam@contoso.com"], code: "invalidOption", message: "hasn't accepted the invitation yet" },
  { names: [], code: "namesNeeded", message: "Name the people" }
])("adds nobody when a name is wrong: $names", async ({ names, code, message }) => {
  const { dashboard, keys } = await prepare()

  await expect(addToTeam("Design", names, {}, keys)).rejects.toMatchObject({
    code,
    message: expect.stringContaining(message)
  })

  expect(changesOf(dashboard)).toEqual([])
})

it("takes out nobody when someone isn't in the team", async () => {
  const { dashboard, keys } = await prepare()

  await expect(removeFromTeam("Design", ["Alex Kim", "Lydia Bauer"], {}, keys)).rejects.toMatchObject({
    message: "Lydia Bauer isn't in the team Design."
  })

  expect(changesOf(dashboard)).toEqual([])
})

it("lists the people, their guests, and who is invited", async () => {
  const { parts, read } = await prepare()

  const text = await read(() => listPeople({}, parts))

  expect(text).toContain("sam@contoso.com | Reviewer | Design | Ends in 5 days")
  expect(text).toContain("Alex Kim | alex@contoso.com | Admin | Design")
  expect(text).toContain("Kim Lee | kim@fabrikam.com | Reviewer | Only Shop")

  const { people } = JSON.parse(await read(() => listPeople({ find: "sam", json: true }, parts)))
  expect(people).toMatchObject([
    { email: "sam@contoso.com", state: "invited", invitationEndsAt: "2026-03-07T12:00:00Z" }
  ])
})

it("invites people, and sends the email again to someone who has one", async () => {
  const { keys, read, state } = await prepare()

  const text = await read(() => invitePeople(["new@contoso.com", "sam@contoso.com"], {}, keys))

  expect(text).toContain("Invited 2 people")
  expect(text).toContain("sam@contoso.com | Sent again")
  expect(state.emails).toEqual(["new@contoso.com", "sam@contoso.com"])

  await read(() => invitePeople(["viewer@contoso.com"], { role: "viewer", teams: "design, web platform" }, keys))
  expect(state.people.at(-1)).toMatchObject({ role: "viewer", teams: [{ name: "Design" }, { name: "Web platform" }] })

  await read(() => invitePeople(["guest@fabrikam.com"], { guest: true }, keys))
  expect(state.people.at(-1)).toMatchObject({ guestOf: { id: "shop" }, teams: [] })
})

it.each([
  { emails: ["contoso.com"], flags: {}, message: "contoso.com isn't an email address." },
  { emails: ["alex@contoso.com"], flags: {}, message: "Alex Kim is in the organization already." },
  { emails: ["sam@contoso.com"], flags: { role: "viewer" as const }, message: "sam@contoso.com was invited before." },
  { emails: ["new@contoso.com"], flags: { guest: true, teams: "Design" }, message: "A guest can't be an admin" },
  { emails: ["new@contoso.com"], flags: { teams: "Sales" }, message: "There is no team called Sales" }
])("invites nobody when something is wrong: $message", async ({ emails, flags, message }) => {
  const { dashboard, keys } = await prepare()

  await expect(invitePeople(emails, flags, keys)).rejects.toThrow(message)
  expect(changesOf(dashboard)).toEqual([])
})

it("changes someone's role and teams, and makes a guest a member", async () => {
  const { keys, read } = await prepare()

  const text = await read(() => editPerson("Lydia Bauer", { role: "admin", teams: "Design" }, keys))

  expect(text).toContain("Role | Admin")
  expect(text).toContain("Teams | Design")

  await expect(editPerson("Kim Lee", { teams: "Design" }, keys)).rejects.toThrow("Add --member")
  await expect(editPerson("Lydia Bauer", { member: true }, keys)).rejects.toThrow("is a member already")
  await expect(editPerson("Lydia Bauer", {}, keys)).rejects.toMatchObject({ code: "valueNeeded" })

  const { person } = JSON.parse(
    await read(() => editPerson("Kim Lee", { member: true, teams: "Design", json: true }, keys))
  )

  expect(person).toMatchObject({ state: "member", guestOf: null, teams: [{ name: "Design" }] })
})

it("removes someone, or takes their invitation back", async () => {
  const { keys, read, state } = await prepare()

  expect(await read(() => removePerson("lydia@contoso.com", { yes: true }, keys))).toContain(
    "Removed Lydia Bauer from the organization"
  )

  expect(await read(() => removePerson("sam@contoso.com", {}, keys))).toContain(
    "Took back the invitation of sam@contoso.com"
  )

  expect(state.people.map(({ id }) => id)).toEqual(["alex", "mona", "mona-2", "kim"])
})

it("says it when the dashboard can't do something yet, or refuses it", async () => {
  const { dashboard, keys } = await prepare()
  const address = "/projects/shop/api/organization/people"
  const people = { organization: "Contoso", people: [], canChange: false }
  dashboard.answers.set(address, { body: people })
  dashboard.answers.set("/projects/shop/api/teams", { status: 403, body: { message: "Only admins can do this." } })

  await expect(createTeam("Apps", {}, keys)).rejects.toMatchObject({
    code: "notAllowed",
    message: "Only admins can do this."
  })

  dashboard.answers.set("/projects/shop/api/teams", { status: 404, body: { message: "No." } })
  await expect(listTeams({}, keys)).rejects.toThrow("you aren't in the organization of Shop")
})

it.each([
  {
    name: "removing someone",
    command: removePerson,
    target: "lydia@contoso.com",
    message:
      "Remove Lydia Bauer (lydia@contoso.com) from Contoso? Lydia Bauer can't open its projects anymore, and leaves its teams. What Lydia Bauer approved stays approved. Add --yes to agree."
  },
  {
    name: "removing a guest",
    command: removePerson,
    target: "kim@fabrikam.com",
    message:
      "Remove Kim Lee (kim@fabrikam.com) from Shop? Kim Lee can't open Shop anymore. What Kim Lee approved stays approved. Add --yes to agree."
  },
  {
    name: "deleting a team",
    command: deleteTeam,
    target: "Web platform",
    message: "Delete the team Web platform from Contoso? Its people and projects stay. Add --yes to agree."
  }
])("needs --yes for $name when nobody can answer", async ({ command, target, message }) => {
  const { dashboard, keys } = await prepare()

  for (const json of [true, false]) {
    await expect(command(target, { json }, keys)).rejects.toMatchObject({ code: "confirmationNeeded", message })
  }

  expect(changesOf(dashboard)).toEqual([])
})

it("asks a person, and only does it for a yes", async () => {
  const { dashboard, keys, state } = await prepare()

  answer("enter", "n")
  expect(await removePerson("lydia@contoso.com", {}, keys)).toBe(130)
  answer("escape")
  expect(await deleteTeam("Web platform", {}, keys)).toBe(130)
  expect(changesOf(dashboard)).toEqual([])

  answer("y")
  expect(await removePerson("lydia@contoso.com", {}, keys)).toBe(0)
  expect(state.people.map(({ id }) => id)).not.toContain("lydia")
})

it("shows a guest who else can open the project", async () => {
  const { dashboard, parts, read } = await prepare()
  const path = "/projects/shop/api"
  dashboard.answers.set(`${path}/organization/people`, { status: 404, body: { message: "Nothing is here." } })
  dashboard.answers.set(`${path}/people?text=al`, {
    body: { people: [{ id: "alex", name: "Alex Kim", email: null }], groups: [], count: 1 }
  })

  const text = await read(() => listPeople({ find: "al" }, parts))
  expect(text).toContain("Shop")
  expect(text).toContain("Can open this project\nAlex Kim")
  expect(JSON.parse(await read(() => listPeople({ find: "al", json: true }, parts)))).toEqual({
    organization: null,
    people: [{ id: "alex", name: "Alex Kim", email: null }]
  })
})
