import { expect, it } from "vite-plus/test"
import { prepareProject } from "../fixtures/dashboard.ts"
import { createOrganization as createFake } from "../fixtures/organization.ts"
import { addDomain, checkDomain, listDomains, removeDomain } from "./domains.ts"
import {
  createOrganization,
  editOrganization,
  joinOrganization,
  listOrganizations,
  showOrganization
} from "./organizations.ts"

const now = () => new Date("2026-03-02T12:00:00Z")

const LINK = "https://app.refracto.dev/invitation?invitation_token=secret"

async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const { source, state } = createFake()
  dashboard.source = source

  const read = async (command: () => Promise<number | void>) => {
    clearOutput()
    await command()

    const text = readOutput()

    return text.startsWith("{") ? text : text.replaceAll(/ {2,}/g, " | ")
  }

  const listChanges = () => dashboard.requests.filter((request) => !request.startsWith("GET"))

  return { keys, listChanges, parts: { keys, now }, read, state }
}

it("lists where someone is, and what they can join", async () => {
  const { keys, read, state } = await prepare()

  const text = await read(() => listOrganizations({}, keys))

  expect(text).toMatch(/Yours\nContoso \| 3 projects/)
  expect(text).toMatch(/You can join\nFabrikam \| 4 people/)
  expect(text).toContain("refracto organizations join Fabrikam")

  expect(JSON.parse(await read(() => listOrganizations({ json: true }, keys)))).toEqual({
    organizations: [{ id: "contoso", name: "Contoso", projectCount: 3 }],
    canJoin: [{ id: "fabrikam", name: "Fabrikam", peopleCount: 4 }]
  })

  state.options = { invitation: null, organizations: [] }
  expect(await read(() => listOrganizations({}, keys))).not.toContain("Yours")
})

it("creates an organization", async () => {
  const { keys, listChanges, read, state } = await prepare()

  await expect(createOrganization(" ", {}, keys)).rejects.toMatchObject({ code: "valueNeeded" })
  expect(listChanges()).toEqual([])

  const text = await read(() => createOrganization("Fabrikam Mail", {}, keys))

  expect(text).toContain("Created Fabrikam Mail")
  expect(text).toContain('refracto projects create --organization "Fabrikam Mail" --open-to everyone')
  expect(state.joined).toEqual(["Fabrikam Mail"])
})

it("joins the only organization that is open, or the one that someone names", async () => {
  const { keys, read, state } = await prepare()

  expect(await read(() => joinOrganization(undefined, {}, keys))).toContain("You are in Fabrikam now")
  await read(() => joinOrganization("fabrikam", {}, keys))
  expect(state.joined).toEqual(["fabrikam", "fabrikam"])
})

it("joins nothing before it is clear which one", async () => {
  const { keys, listChanges, state } = await prepare()

  await expect(joinOrganization("Fabrikan", {}, keys)).rejects.toMatchObject({
    code: "notAllowed",
    message: "There is no organization called Fabrikan that you can join. Did you mean Fabrikam?"
  })

  state.options = {
    invitation: null,
    organizations: [
      { id: "one", name: "Fabrikam", peopleCount: 4 },
      { id: "two", name: "Fabrikam", peopleCount: 9 }
    ]
  }

  await expect(joinOrganization("Fabrikam", {}, keys)).rejects.toMatchObject({ code: "choiceNeeded" })
  state.options = { invitation: null, organizations: [] }
  await expect(joinOrganization(undefined, {}, keys)).rejects.toMatchObject({ code: "notAllowed" })
  expect(listChanges()).toEqual([])
})

it("accepts an invitation with the link from the email", async () => {
  const { keys, read, state } = await prepare()

  const invitation = {
    state: "open",
    id: "secret",
    organization: "Fabrikam",
    project: null,
    invitedBy: "Mona Kane",
    role: "viewer"
  } as const

  state.options = { invitation, organizations: [] }
  expect(await read(() => joinOrganization(LINK, {}, keys))).toContain("You are in Fabrikam now")

  state.options = { invitation: { ...invitation, project: "Mail" }, organizations: [] }
  const answer = await read(() => joinOrganization(LINK, { json: true }, keys))

  expect(JSON.parse(answer)).toEqual({ organization: "Fabrikam", project: "Mail" })
  expect(state.joined).toEqual(["secret", "secret"])
})

it("says what is wrong with an invitation, and never repeats its secret", async () => {
  const { keys, listChanges, state } = await prepare()
  const failure = () => joinOrganization(LINK, {}, keys).catch((error: Error) => error)

  state.options = { invitation: { state: "expired" }, organizations: [] }
  expect(await failure()).toMatchObject({ code: "invitationEnded", message: expect.not.stringContaining("secret") })

  state.options = {
    invitation: { state: "forSomeoneElse", organization: "Fabrikam", project: null },
    organizations: []
  }

  expect(await failure()).toMatchObject({ code: "notAllowed", message: expect.not.stringContaining("secret") })

  await expect(joinOrganization("https://contoso.com/", {}, keys)).rejects.toMatchObject({ code: "invalidOption" })
  expect(listChanges()).toEqual([])
})

it("shows and changes the settings of an organization", async () => {
  const { keys, listChanges, read } = await prepare()

  const text = await read(() => showOrganization({}, keys))

  expect(text).toContain("New people join as | Reviewer")
  expect(text).toContain("Domains | contoso.com, fabrikam.com")

  await expect(editOrganization({}, keys)).rejects.toMatchObject({ code: "valueNeeded" })
  await expect(editOrganization({ name: " " }, keys)).rejects.toMatchObject({ code: "valueNeeded" })
  expect(listChanges()).toEqual([])

  const answer = await read(() => editOrganization({ name: "Contoso Ltd", newPeople: "viewer", json: true }, keys))

  expect(JSON.parse(answer)).toEqual({
    id: "contoso",
    name: "Contoso Ltd",
    newPeopleRole: "viewer",
    domains: ["contoso.com", "fabrikam.com"]
  })
})

it("lists the domains, and the records that they need", async () => {
  const { parts, read } = await prepare()

  const text = await read(() => listDomains({}, parts))

  expect(text).toContain("contoso.com | Verified")
  expect(text).toContain("fabrikam.com | Checked 2 hours ago | Not found")
  expect(text).toMatch(/Add this TXT record to fabrikam\.com\nName \| _refracto\.fabrikam\.com\nValue \| refracto-/)
  expect(text).toContain("refracto domains check fabrikam.com")
})

it("adds, checks, and removes a domain", async () => {
  const { keys, listChanges, parts, read } = await prepare()

  const text = await read(() => addDomain("Contoso.org", {}, keys))

  expect(text).toContain("Added contoso.org")
  expect(text).toContain("TXT record | _refracto.contoso.org")
  expect(await read(() => checkDomain("contoso.org", {}, keys))).toContain("contoso.org is being checked again")
  expect(await read(() => checkDomain("CONTOSO.com", {}, keys))).toContain("contoso.com is verified")

  const before = listChanges().length

  await expect(removeDomain("fabrikam.com", {}, keys)).rejects.toMatchObject({
    code: "confirmationNeeded",
    message: expect.stringContaining("Remove fabrikam.com from Contoso? Everyone who is in Contoso stays.")
  })

  expect(listChanges()).toHaveLength(before)
  await read(() => removeDomain("fabrikam.com", { yes: true }, keys))

  const changes = listChanges().length
  await expect(removeDomain("fabrikam.com", {}, keys)).rejects.toMatchObject({ code: "invalidOption" })
  expect(listChanges()).toHaveLength(changes)

  const { domains } = JSON.parse(await read(() => listDomains({ json: true }, parts)))
  expect(domains.map(({ name }: { name: string }) => name)).toEqual(["contoso.com", "contoso.org"])
})
