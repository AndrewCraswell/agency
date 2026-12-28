import type { OrganizationPeople } from "@better-apps/refracto/review/model"
import { GenericServerException, type WorkOS } from "@workos-inc/node"
import { createEmulator, type Emulator } from "@workos/emulate"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { connectWorkos } from "./connectWorkos.ts"
import { createOrganization } from "./createOrganization.ts"
import { createDashboard } from "./dashboard.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { newOrganizations } from "./newOrganizations.ts"
import { organizationPages } from "./organizationPages.ts"
import { organizationRecords, type OrganizationRecords } from "./organizationRecords.ts"
import { workosMembers } from "./workosMembers.ts"
import { workosSignIn } from "./workosSignIn.ts"

const ADDRESS = "https://refracto.example.com"
const DAY_MS = 24 * 60 * 60_000
const CHOICES = { role: "reviewer", teamIds: [], projectId: null } as const

let emulator: Emulator
let workos: WorkOS
let records: OrganizationRecords
let dashboard: ReturnType<typeof createDashboard>

let contoso: string
let shop: string
let design: string
let payments: string

/** What a page sends. */
type Body = Readonly<Record<string, boolean | string | null | readonly string[]>>

const openBrowser = () => openBrowserAt(ADDRESS)

type Browser = ReturnType<typeof openBrowser>

const connectTo = ({ apiKey, url }: Emulator) =>
  connectWorkos({
    clientId: "client_refracto",
    apiKey,
    server: { apiHostname: "localhost", port: Number(new URL(url).port), https: false }
  })

const emailOf = (name: string) => `${name}@contoso.example`
const linkOf = (token: string) => `/invitation?invitation_token=${token}`

async function addPerson(name: string, roleSlug?: string): Promise<string> {
  const { id } = await workos.userManagement.createUser({ email: emailOf(name), firstName: name, emailVerified: true })

  if (roleSlug) {
    const { data } = await workos.organizations.listOrganizations()
    const organizationId = data.find(({ externalId }) => externalId === contoso)!.id
    await workos.userManagement.createOrganizationMembership({ organizationId, userId: id, roleSlug })
  }

  return id
}

const addProject = async (name: string, organizationId: string, isOpenToEveryone: boolean) => {
  const place = { host: "github.com", repositoryId: name, repository: `contoso/${name}`, folder: "" }

  return (await records.addProject({ organizationId, name, ...place, isOpenToEveryone }))!
}

/** WorkOS sends the code by email. */
async function readCode(email: string): Promise<string> {
  const headers = { authorization: `Bearer ${emulator.apiKey}` }
  const events = await fetch(`${emulator.url}/events?events=magic_auth.created&limit=100`, { headers })
  const { data } = await events.json()

  const ids = data.flatMap(({ data: sent }: { data: { email: string; id: string } }) =>
    sent.email === email ? [sent.id] : []
  )

  // The newest one, because they are in the order of time.
  return (await workos.userManagement.getMagicAuth(ids.toSorted().at(-1))).code
}

/** As the page for signing in does it, for someone who comes from another page. */
async function signIn(browser: Browser, email: string, page = "/") {
  const sent = await dashboard(browser.toPost("/auth/code", { email, page }))
  expect(sent.status).toBe(204)
  const code = await readCode(email)
  const entered = browser.keepCookies(await dashboard(browser.toPost("/auth/session", { email, code })))
  expect(entered.status).toBe(204)

  return browser
}

const signInAs = (name: string) => signIn(openBrowser(), emailOf(name))

function send(browser: Browser, path: string, method = "GET", body: Body = {}) {
  const headers = { "content-type": "application/json", origin: ADDRESS }

  return dashboard(browser.toRequest(path, method === "GET" ? {} : { method, headers, body: JSON.stringify(body) }))
}

const inShop = (path: string) => `/projects/${shop}/api${path}`

const invite = (browser: Browser, names: readonly string[], choices: Body = {}) =>
  send(browser, inShop("/organization/people"), "POST", { emails: names.map(emailOf), ...CHOICES, ...choices })

async function listPeople(browser: Browser): Promise<OrganizationPeople> {
  const answer = await send(browser, inShop("/organization/people"))
  expect(answer.status).toBe(200)

  return answer.json()
}

const namesIn = ({ people }: OrganizationPeople) => people.map(({ name, email }) => name ?? email)

const findInvited = async (browser: Browser, name: string) =>
  (await listPeople(browser)).people.find(({ email }) => email === emailOf(name))!

/** From the newest email to this person. */
async function readToken(name: string): Promise<string> {
  const { data } = await workos.userManagement.listInvitations({ email: emailOf(name) })
  const newest = data.find(({ state }) => state === "pending") ?? data[0]!

  return newest.token
}

const readOptions = async (browser: Browser, token: string) =>
  (await send(browser, `/api/new-organization?invitation=${token}`)).json()

const accept = (browser: Browser, token: string) => send(browser, `/api/invitations/${token}/accept`, "POST")

beforeEach(async () => {
  const roles = ["admin", "reviewer", "viewer"].map((slug) => ({ slug, name: slug }))
  emulator = await createEmulator({ port: 0, seed: { roles } })
  workos = connectTo(emulator)
  records = organizationRecords(await memoryDatabase())
  contoso = await createOrganization({ workos, records, name: "Contoso", founderId: await addPerson("ada") })
  const bob = await addPerson("bob", "reviewer")
  shop = await addProject("shop", contoso, true)
  const plans = await addProject("plans", contoso, false)
  design = await records.addTeam({ organizationId: contoso, name: "Design", people: [bob], projects: [shop] })
  payments = await records.addTeam({ organizationId: contoso, name: "Payments", projects: [plans] })

  const members = workosMembers(workos)

  dashboard = createDashboard({
    assets: { fetch: async ({ url }) => new Response(`the file ${new URL(url).pathname}`) },
    signIn: workosSignIn({
      address: ADDRESS,
      workos,
      secret: "a-long-secret-that-only-this-test-knows",
      onSignIn: (person) => records.savePerson(person)
    }),
    findProject: async () => null,
    organizations: newOrganizations({ workos, records }),
    organization: organizationPages({ workos, records, members })
  })
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await emulator.close()
})

it("brings someone without an account from their email into the organization and its teams", async () => {
  const ada = await signInAs("ada")
  expect((await invite(ada, ["kim"], { role: "viewer", teamIds: [payments] })).status).toBe(200)

  const token = await readToken("kim")
  const kim = openBrowser()
  const signedOut = await dashboard(kim.toRequest(linkOf(token)))
  const signInPage = new URL(signedOut.headers.get("location")!)

  expect(signInPage.pathname).toBe("/sign-in")

  const page = signInPage.searchParams.get("page")!
  await signIn(kim, emailOf("kim"), page)
  const opened = await dashboard(kim.toRequest(page))

  expect(opened.headers.get("location")).toBe(`${ADDRESS}/organizations/new?invitation=${token}`)
  expect(await readOptions(kim, token)).toEqual({
    invitation: { state: "open", id: token, organization: "Contoso", project: null, invitedBy: "ada", role: "viewer" },
    organizations: []
  })
  // They haven't decided yet, so they are still on the list as invited.
  expect(await findInvited(ada, "kim")).toMatchObject({ name: null, expiresAt: expect.any(String) })

  expect((await accept(kim, token)).status).toBe(200)

  expect(await findInvited(ada, "kim")).toMatchObject({
    id: expect.stringMatching(/^user_/),
    role: "viewer",
    teams: [{ id: payments, name: "Payments" }],
    expiresAt: null
  })
  expect((await send(kim, inShop("/organization"))).status).toBe(200)
})

it("opens someone's projects when they use the link again after they have joined", async () => {
  await invite(await signInAs("ada"), ["kim"])
  const token = await readToken("kim")
  const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(token))
  await accept(kim, token)

  expect((await dashboard(kim.toRequest(linkOf(token)))).headers.get("location")).toBe(`${ADDRESS}/projects`)
  expect((await accept(kim, token)).status).toBe(410)
})

it("lets someone join who has an account and is signed in already", async () => {
  await addPerson("kim")
  const kim = await signInAs("kim")
  await invite(await signInAs("ada"), ["kim"])

  expect((await send(kim, inShop("/organization"))).status).toBe(404)
  expect((await accept(kim, await readToken("kim"))).status).toBe(200)
  expect((await send(kim, inShop("/organization"))).status).toBe(200)
})

it("keeps an invitation for its own address, whoever tries it first", async () => {
  await addPerson("eve")
  await invite(await signInAs("ada"), ["kim"])
  const token = await readToken("kim")
  const eve = await signIn(openBrowser(), emailOf("eve"), linkOf(token))

  expect(await readOptions(eve, token)).toEqual({
    invitation: { state: "forSomeoneElse", organization: "Contoso", project: null },
    organizations: []
  })
  const refused = await accept(eve, token)
  expect(refused.status).toBe(403)
  expect(await refused.json()).toEqual({ message: "This invitation isn’t for eve@contoso.example." })
  expect((await send(eve, inShop("/organization"))).status).toBe(404)

  // The page for the wrong account leads back to itself.
  const kim = await signIn(openBrowser(), emailOf("kim"), `/organizations/new?invitation=${token}`)
  expect((await accept(kim, token)).status).toBe(200)
})

it.each(["nothing", "..%2Forganizations"])(
  "says that an invitation has expired when nobody knows it: %s",
  async (token) => {
    await addPerson("kim")
    const kim = await signInAs("kim")

    expect(await readOptions(kim, token)).toEqual({ invitation: { state: "expired" }, organizations: [] })
    expect((await accept(kim, token)).status).toBe(410)
  }
)

it("lets someone back in whom an admin removed, once they join again", async () => {
  const bob = await signInAs("bob")
  const ada = await signInAs("ada")
  const { id } = (await listPeople(ada)).people.find(({ name }) => name === "bob")!
  const organizationId = (await records.findProject(shop))!.workosOrganizationId
  const { data } = await workos.userManagement.listOrganizationMemberships({ organizationId, userId: id })
  await records.removePerson(contoso, { id, email: emailOf("bob") })
  await workos.userManagement.deleteOrganizationMembership(data[0]!.id)

  expect(namesIn(await listPeople(ada))).toEqual(["ada"])
  expect((await invite(ada, ["bob"])).status).toBe(200)
  const token = await readToken("bob")
  // This alone lets nobody in.
  await signIn(bob, emailOf("bob"), linkOf(token))
  expect((await send(bob, inShop("/organization"))).status).toBe(404)

  expect((await accept(bob, token)).status).toBe(200)
  expect((await send(bob, inShop("/organization"))).status).toBe(200)
})

describe("the list of people", () => {
  it("has everyone who was invited first, then the person who is looking", async () => {
    const ada = await signInAs("ada")
    const bob = await signInAs("bob")
    await invite(ada, ["zoe", "kim"], { teamIds: [design, payments] })

    const forAda = await listPeople(ada)
    expect(namesIn(forAda)).toEqual([emailOf("kim"), emailOf("zoe"), "ada", "bob"])
    expect(forAda).toMatchObject({ organization: "Contoso", canChange: true })
    expect(forAda.people[0]!.teams.map(({ name }) => name)).toEqual(["Design", "Payments"])

    const forBob = await listPeople(bob)
    expect(namesIn(forBob)).toEqual([emailOf("kim"), emailOf("zoe"), "bob", "ada"])
    expect(forBob.canChange).toBe(false)
    // Bob can't open what the other team has, so its name stays away from him.
    expect(forBob.people[0]!.teams.map(({ name }) => name)).toEqual(["Design"])
  })

  it("stays closed for everyone outside the organization", async () => {
    await addPerson("eve")
    await records.inviteGuest(shop, emailOf("eve"), "reviewer")
    const eve = await signInAs("eve")
    const paths = ["/organization", "/organization/people", "/organization/projects", "/teams"]
    const answers = await Promise.all(paths.map((path) => send(eve, inShop(path))))

    expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404])
    expect((await invite(eve, ["kim"])).status).toBe(404)
  })
})

it("has what an admin can choose from, and only shows others what they can open", async () => {
  const ada = await signInAs("ada")
  const bob = await signInAs("bob")
  const read = async (browser: Browser, path: string) => (await send(browser, inShop(path))).json()

  expect(await read(ada, "/teams")).toMatchObject({
    organization: "Contoso",
    canChange: true,
    teams: [
      { id: design, name: "Design", isMine: false, people: [{ name: "bob" }], peopleCount: 1, projectCount: 1 },
      { id: payments, name: "Payments", isMine: false, people: [], peopleCount: 0, projectCount: 1 }
    ]
  })
  expect(await read(bob, "/teams")).toMatchObject({ canChange: false, teams: [{ id: design, isMine: true }] })
  expect(await read(ada, "/organization/projects")).toMatchObject([{ name: "plans" }, { id: shop, name: "shop" }])
  expect((await send(bob, inShop("/organization/projects"))).status).toBe(403)
  expect(await read(bob, "/organization")).toMatchObject({
    id: contoso,
    name: "Contoso",
    domains: [],
    canChange: false
  })
})

describe("inviting", () => {
  it("is only for admins", async () => {
    const ada = await signInAs("ada")
    const bob = await signInAs("bob")
    await invite(ada, ["kim"])
    const path = inShop(`/organization/people/${(await findInvited(ada, "kim")).id}`)

    const answers = [
      await invite(bob, ["zoe"]),
      await send(bob, `${path}/invitation`, "POST"),
      await send(bob, path, "DELETE")
    ]

    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403])
    expect(namesIn(await listPeople(ada))).toEqual([emailOf("kim"), "ada", "bob"])
  })

  it("sends nothing when one of the addresses is on the list, or a team is gone", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"])

    const answers = [
      await invite(ada, ["zoe", "Kim"]),
      await invite(ada, ["zoe", "bob"]),
      await invite(ada, ["zoe"], { teamIds: ["gone"] }),
      await invite(ada, ["zoe"], { role: "owner" }),
      await invite(ada, []),
      await invite(
        ada,
        Array.from({ length: 51 }, (_, index) => `person-${index}`)
      ),
      await invite(ada, ["zoe"], { projectId: shop, role: "admin" }),
      await invite(ada, ["zoe"], { projectId: "gone" })
    ]

    expect(answers.map(({ status }) => status)).toEqual([409, 409, 409, 400, 400, 400, 400, 409])
    expect(await answers[0]!.json()).toEqual({ message: "kim@contoso.example is on the list already." })
    expect(namesIn(await listPeople(ada))).toEqual([emailOf("kim"), "ada", "bob"])
  })

  it("says how many were sent when WorkOS stops answering in between", async () => {
    const ada = await signInAs("ada")
    vi.spyOn(console, "error").mockReturnValue()
    const users = connectTo(emulator).userManagement
    vi.spyOn(workos.userManagement, "sendInvitation").mockImplementation(async (options) => {
      if (options.email === emailOf("zoe")) {
        throw new TypeError("fetch failed")
      }

      return users.sendInvitation(options)
    })

    const answer = await invite(ada, ["kim", "zoe"])

    expect(answer.status).toBe(503)
    expect(await answer.json()).toEqual({ message: "1 of 2 invitations were sent. The list shows which ones." })
    expect(namesIn(await listPeople(ada))).toEqual([emailOf("kim"), "ada", "bob"])
  })

  it("leaves no invitation behind that Refracto doesn't know", async () => {
    const ada = await signInAs("ada")
    vi.spyOn(console, "error").mockReturnValue()
    const save = vi.spyOn(records, "saveInvitation").mockRejectedValueOnce(new Error("The database is away."))

    expect((await invite(ada, ["kim"])).status).toBe(503)
    expect(save).toHaveBeenCalledOnce()
    const { data } = await workos.userManagement.listInvitations({ email: emailOf("kim") })
    expect(data.map(({ state }) => state)).toEqual(["revoked"])
    expect((await invite(ada, ["kim"])).status).toBe(200)
  })

  it("replaces an invitation that only WorkOS knows", async () => {
    const organizationId = (await records.findProject(shop))!.workosOrganizationId
    await workos.userManagement.sendInvitation({ email: emailOf("kim"), organizationId, roleSlug: "admin" })
    const ada = await signInAs("ada")

    expect((await invite(ada, ["kim"], { role: "viewer" })).status).toBe(200)
    expect(await findInvited(ada, "kim")).toMatchObject({ role: "viewer" })
  })
})

describe("an invitation that was sent", () => {
  it("can be sent again, with the whole time to answer", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"], { teamIds: [design] })
    const before = await findInvited(ada, "kim")
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3 * DAY_MS })

    expect((await send(ada, inShop(`/organization/people/${before.id}/invitation`), "POST")).status).toBe(200)

    const after = await findInvited(ada, "kim")
    expect(after).toMatchObject({ role: "reviewer", teams: [{ name: "Design" }] })
    expect(Date.parse(after.expiresAt!) - Date.parse(before.expiresAt!)).toBeGreaterThan(2.9 * DAY_MS)
  })

  it("stops working after a week, and can be sent again after that", async () => {
    const ada = await signInAs("ada")
    await addPerson("kim")
    await invite(ada, ["kim"], { teamIds: [design] })
    const [token, before] = [await readToken("kim"), await findInvited(ada, "kim")]
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 8 * DAY_MS })
    const later = await signInAs("ada")
    const kim = await signInAs("kim")

    expect(await readOptions(kim, token)).toMatchObject({ invitation: { state: "expired" } })
    expect((await accept(kim, token)).status).toBe(410)

    expect((await send(later, inShop(`/organization/people/${before.id}/invitation`), "POST")).status).toBe(200)
    expect((await accept(kim, await readToken("kim"))).status).toBe(200)
    expect(await findInvited(later, "kim")).toMatchObject({ expiresAt: null, teams: [{ name: "Design" }] })
  })

  it("stops working after a week for someone who has signed in with it, and can be sent again after that", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"], { teamIds: [design] })
    const [token, before] = [await readToken("kim"), await findInvited(ada, "kim")]
    // WorkOS counts it as accepted from here on, and no longer says when it ends.
    await signIn(openBrowser(), emailOf("kim"), linkOf(token))
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 8 * DAY_MS })
    const later = await signInAs("ada")
    const kim = await signInAs("kim")

    expect(await readOptions(kim, token)).toMatchObject({ invitation: { state: "expired" } })
    expect((await accept(kim, token)).status).toBe(410)
    expect((await send(kim, inShop("/organization"))).status).toBe(404)

    expect((await send(later, inShop(`/organization/people/${before.id}/invitation`), "POST")).status).toBe(200)
    const after = await findInvited(later, "kim")
    const again = await readToken("kim")
    expect(Date.parse(after.expiresAt!) - Date.now()).toBeGreaterThan(6.9 * DAY_MS)
    // The old email stays without effect.
    expect((await accept(kim, token)).status).toBe(410)
    expect((await accept(kim, again)).status).toBe(200)
    expect(await findInvited(later, "kim")).toMatchObject({ expiresAt: null, teams: [{ name: "Design" }] })
  })

  it("lets nobody in after an admin took it back, even if they have signed in with it", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim", "zoe"])
    const [kimToken, zoeToken] = [await readToken("kim"), await readToken("zoe")]
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(kimToken))

    for (const name of ["kim", "zoe"]) {
      const { id } = await findInvited(ada, name)
      expect((await send(ada, inShop(`/organization/people/${id}`), "DELETE")).status).toBe(200)
      expect((await send(ada, inShop(`/organization/people/${id}`), "DELETE")).status).toBe(404)
    }

    expect(namesIn(await listPeople(ada))).toEqual(["ada", "bob"])
    expect((await accept(kim, kimToken)).status).toBe(410)
    expect((await send(kim, inShop("/organization"))).status).toBe(404)
    await addPerson("zoe").catch(() => null)
    const zoe = await signIn(openBrowser(), emailOf("zoe"), linkOf(zoeToken))
    expect((await accept(zoe, zoeToken)).status).toBe(410)
  })

  it("belongs to one organization, so an admin of another one can't touch it", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"])
    const { id } = await findInvited(ada, "kim")
    const fabrikam = await createOrganization({ workos, records, name: "Fabrikam", founderId: await addPerson("eve") })
    const rival = await addProject("rival", fabrikam, true)
    const eve = await signInAs("eve")
    const path = `/projects/${rival}/api/organization/people/${id}`

    expect((await send(eve, path, "DELETE")).status).toBe(404)
    expect((await send(eve, `${path}/invitation`, "POST")).status).toBe(404)
    expect((await findInvited(ada, "kim")).id).toBe(id)
  })
})

it("answers a broken address as one that doesn't exist", async () => {
  const ada = await signInAs("ada")

  const answers = [
    await send(ada, inShop("/organization/people/%zz"), "DELETE"),
    await send(ada, inShop("/organization/people/%zz/invitation"), "POST"),
    await send(ada, "/api/invitations/%zz/accept", "POST")
  ]

  expect(answers.map(({ status }) => status)).toEqual([404, 404, 404])
})

describe("changing people", () => {
  const change = (browser: Browser, id: string, choices: Body) =>
    send(browser, inShop(`/organization/people/${id}`), "PATCH", choices)

  const remove = (browser: Browser, id: string) => send(browser, inShop(`/organization/people/${id}`), "DELETE")

  it("gives someone another role and other teams", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const { id } = await findInvited(ada, "bob")

    expect((await change(ada, id, { role: "admin" })).status).toBe(200)
    expect((await change(ada, id, { teamIds: [payments] })).status).toBe(200)

    expect(await findInvited(ada, "bob")).toMatchObject({ role: "admin", teams: [{ id: payments }] })
    // An admin sees what the others can't.
    expect((await send(bob, inShop("/organization/projects"))).status).toBe(200)

    expect((await change(ada, id, { teamIds: [] })).status).toBe(200)
    expect(await findInvited(ada, "bob")).toMatchObject({ role: "admin", teams: [] })
  })

  it("shows the name of someone in a team who has never signed in", async () => {
    const ada = await signInAs("ada")
    await addPerson("zoe", "viewer")
    await change(ada, (await findInvited(ada, "zoe")).id, { teamIds: [payments] })

    expect(await (await send(ada, inShop("/teams"))).json()).toMatchObject({
      teams: [{ id: design }, { id: payments, people: [{ name: "zoe" }], peopleCount: 1 }]
    })
  })

  it("keeps someone as admin, also when two give up the role at once", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const [me, other] = [await findInvited(ada, "ada"), await findInvited(ada, "bob")]
    // Someone who hasn't joined yet doesn't count.
    await invite(ada, ["kim"], { role: "admin" })
    await signIn(openBrowser(), emailOf("kim"), linkOf(await readToken("kim")))

    const refused = await change(ada, me.id, { role: "viewer" })
    expect(refused.status).toBe(409)
    expect(await refused.json()).toEqual({ message: "Make someone else an admin first." })
    expect((await remove(ada, me.id)).status).toBe(409)
    expect(await findInvited(ada, "ada")).toMatchObject({ role: "admin" })

    await change(ada, other.id, { role: "admin" })
    await Promise.all([change(ada, me.id, { role: "viewer" }), change(bob, other.id, { role: "reviewer" })])

    const { people } = await listPeople(ada)
    expect(people.some(({ role, expiresAt }) => role === "admin" && !expiresAt)).toBe(true)
  })

  it("changes what is waiting for someone who is invited, even if they have signed in already", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"], { role: "admin", teamIds: [design] })
    const token = await readToken("kim")
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(token))
    const { id } = await findInvited(ada, "kim")

    expect((await change(ada, id, { role: "viewer" })).status).toBe(200)
    expect((await change(ada, id, { teamIds: [payments] })).status).toBe(200)
    expect(await readOptions(kim, token)).toMatchObject({ invitation: { role: "viewer" } })
    expect((await accept(kim, token)).status).toBe(200)

    expect(await findInvited(ada, "kim")).toMatchObject({ role: "viewer", teams: [{ id: payments }], expiresAt: null })
    expect((await send(kim, inShop("/organization/projects"))).status).toBe(403)
    // The list was open for a while, and the invitation is gone.
    expect((await change(ada, id, { role: "admin" })).status).toBe(404)
  })

  it("lets nobody else touch an invitation while the person is joining", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"], { teamIds: [design] })
    const token = await readToken("kim")
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(token))
    const { id } = await findInvited(ada, "kim")
    const finish = records.acceptInvitation.bind(records)
    const meanwhile: Response[] = []

    vi.spyOn(records, "acceptInvitation").mockImplementationOnce(async (...options) => {
      meanwhile.push(
        await change(ada, id, { role: "admin" }),
        await remove(ada, id),
        await send(ada, inShop(`/organization/people/${id}/invitation`), "POST"),
        await accept(kim, token)
      )

      return finish(...options)
    })

    expect((await accept(kim, token)).status).toBe(200)
    expect(meanwhile.map(({ status }) => status)).toEqual([409, 409, 409, 409])
    expect(await meanwhile[0]!.json()).toEqual({
      message: "Someone is using this invitation right now. Try again in a moment."
    })
    expect(await findInvited(ada, "kim")).toMatchObject({ role: "reviewer", teams: [{ id: design }], expiresAt: null })
  })

  it("lets nobody join while an admin takes the invitation back", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"])
    const token = await readToken("kim")
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(token))
    const forget = records.deleteInvitation.bind(records)
    const tried = vi.fn<(status: number) => void>()

    vi.spyOn(records, "deleteInvitation").mockImplementationOnce(async (asked) => {
      tried((await accept(kim, token)).status)

      return forget(asked)
    })

    expect((await remove(ada, (await findInvited(ada, "kim")).id)).status).toBe(200)
    expect(tried).toHaveBeenCalledWith(409)
    expect((await accept(kim, token)).status).toBe(410)
    expect((await send(kim, inShop("/organization"))).status).toBe(404)
  })

  it("can use an invitation again after a request that failed, or that never ended", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim", "zoe"])
    const [kimToken, zoeToken] = [await readToken("kim"), await readToken("zoe")]
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(kimToken))
    const zoe = await signIn(openBrowser(), emailOf("zoe"), linkOf(zoeToken))
    vi.spyOn(console, "error").mockReturnValue()
    vi.spyOn(records, "acceptInvitation").mockRejectedValueOnce(new Error("The database is away."))

    expect((await accept(kim, kimToken)).status).toBe(503)
    expect((await accept(kim, kimToken)).status).toBe(200)

    await records.claim("invitation", (await findInvited(ada, "zoe")).id)
    expect((await accept(zoe, zoeToken)).status).toBe(409)
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 })
    expect((await accept(zoe, zoeToken)).status).toBe(200)
  })

  it("changes people one after the other, so nobody gives up a role that another admin is giving up", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const [me, other] = [await findInvited(ada, "ada"), await findInvited(ada, "bob")]
    await change(ada, other.id, { role: "admin" })
    const { userManagement: users } = workos
    const update = users.updateOrganizationMembership.bind(users)
    const meanwhile: Response[] = []

    vi.spyOn(users, "updateOrganizationMembership").mockImplementationOnce(async (...options) => {
      meanwhile.push(await change(bob, other.id, { role: "viewer" }), await remove(bob, other.id))

      return update(...options)
    })

    expect((await change(ada, me.id, { role: "viewer" })).status).toBe(200)
    expect(meanwhile.map(({ status }) => status)).toEqual([409, 409])
    expect(await meanwhile[0]!.json()).toEqual({
      message: "Someone else is changing the organization right now. Try again in a moment."
    })
    const last = await change(bob, other.id, { role: "viewer" })
    expect(await last.json()).toEqual({ message: "Make someone else an admin first." })
  })

  it("stops a change that took so long that another request has taken over", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const [me, other] = [await findInvited(ada, "ada"), await findInvited(ada, "bob")]
    await change(ada, other.id, { role: "admin" })
    const { userManagement: users } = workos
    const listUsers = users.listUsers.bind(users)
    const meanwhile: Response[] = []

    vi.spyOn(users, "listUsers").mockImplementationOnce(async (...options) => {
      const answer = await listUsers(...options)
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 })
      meanwhile.push(await change(bob, other.id, { role: "viewer" }))

      return answer
    })

    expect((await change(ada, me.id, { role: "viewer" })).status).toBe(409)
    expect(meanwhile.map(({ status }) => status)).toEqual([200])
    expect(await findInvited(ada, "ada")).toMatchObject({ role: "admin" })
  })

  it("leaves a claim alone that another request has by now", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"])
    const { id } = await findInvited(ada, "kim")
    const first = await records.claim("invitation", id)
    expect(await records.claim("invitation", id)).toBeNull()

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 })
    const second = await records.claim("invitation", id)
    expect(await records.renewClaim("invitation", id, first!)).toBeNull()
    await records.endClaim("invitation", id, first!)
    expect(await records.claim("invitation", id)).toBeNull()

    await records.endClaim("invitation", id, second!)
    expect(await records.claim("invitation", id)).not.toBeNull()
  })

  it("removes someone until they are invited again", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const { id } = await findInvited(ada, "bob")

    expect((await remove(ada, id)).status).toBe(200)

    expect(namesIn(await listPeople(ada))).toEqual(["ada"])
    expect((await send(bob, inShop("/organization"))).status).toBe(404)
    expect((await workos.userManagement.listOrganizationMemberships({ userId: id })).data).toEqual([])
    expect((await remove(ada, id)).status).toBe(404)
    expect((await change(ada, id, { role: "admin" })).status).toBe(404)

    await invite(ada, ["bob"], { role: "viewer" })
    expect((await accept(bob, await readToken("bob"))).status).toBe(200)
    // The old teams don't come back by themselves.
    expect(await findInvited(ada, "bob")).toMatchObject({ role: "viewer", teams: [] })
  })

  it("keeps someone out whom WorkOS didn't remove, and can still invite them", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const { id } = await findInvited(ada, "bob")
    const { userManagement: users } = workos
    const log = vi.spyOn(console, "error").mockReturnValue()
    vi.spyOn(users, "deleteOrganizationMembership").mockRejectedValueOnce(new TypeError("fetch failed"))

    expect((await remove(ada, id)).status).toBe(200)
    expect(log).toHaveBeenCalledOnce()
    expect((await send(bob, inShop("/organization"))).status).toBe(404)
    expect(namesIn(await listPeople(ada))).toEqual(["ada"])

    // The real WorkOS refuses this, and its stand-in doesn't.
    vi.spyOn(users, "sendInvitation").mockRejectedValueOnce(
      new GenericServerException(400, "Already a member.", { code: "user_already_organization_member" }, "request")
    )
    expect((await invite(ada, ["bob"])).status).toBe(200)
    expect((await accept(bob, await readToken("bob"))).status).toBe(200)
  })

  it("refuses what can't be, and everyone who isn't an admin", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const { id } = await findInvited(ada, "bob")
    const { id: adaId } = await findInvited(ada, "ada")

    const answers = [
      await change(ada, id, {}),
      await change(ada, id, { role: "owner" }),
      await change(ada, id, { teamIds: ["gone"] }),
      await change(ada, "user_nobody", { role: "admin" }),
      await change(bob, id, { role: "admin" }),
      await remove(bob, adaId)
    ]

    expect(answers.map(({ status }) => status)).toEqual([400, 400, 409, 404, 403, 403])
    expect(await findInvited(ada, "bob")).toMatchObject({ role: "reviewer", teams: [{ id: design }] })
  })
})

describe("teams", () => {
  const inTeam = (path: string) => inShop(`/teams/${path}`)
  const readTeam = async (browser: Browser, id: string) => (await send(browser, inTeam(id))).json()

  it("shows who is in a team, and what they can open", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]

    expect(await readTeam(ada, design)).toMatchObject({
      id: design,
      name: "Design",
      organization: "Contoso",
      isMine: false,
      people: [{ person: { name: "bob", email: emailOf("bob") }, role: "reviewer" }],
      hasAllProjects: false,
      projects: [{ id: shop, name: "shop", approval: "can", isOnlyHere: false }],
      canChange: true
    })
    expect(await readTeam(ada, payments)).toMatchObject({ people: [], projects: [{ name: "plans", isOnlyHere: true }] })
    expect(await readTeam(bob, design)).toMatchObject({ isMine: true, canChange: false })
    // Its name could tell Bob about a project that he can't open.
    expect((await send(bob, inTeam(payments))).status).toBe(404)
    expect((await send(ada, inTeam("gone"))).status).toBe(404)
  })

  it("makes a team with people and projects", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const zoe = await addPerson("zoe", "viewer")
    const team = { name: " Loyalty ", personIds: [zoe], projectIds: [shop] }

    const made = await send(ada, inShop("/teams"), "POST", team)
    expect(made.status).toBe(200)
    const { teamId } = await made.json()

    expect(await readTeam(ada, teamId)).toMatchObject({
      name: "Loyalty",
      people: [{ person: { name: "zoe" }, role: "viewer" }],
      projects: [{ id: shop }]
    })
    // She has never signed in.
    expect(await (await send(ada, inShop("/teams"))).json()).toMatchObject({
      teams: [{ name: "Design" }, { name: "Loyalty", people: [{ name: "zoe" }] }, { name: "Payments" }]
    })

    const answers = [
      await send(ada, inShop("/teams"), "POST", { ...team, name: "design" }),
      await send(ada, inShop("/teams"), "POST", { ...team, name: " " }),
      await send(ada, inShop("/teams"), "POST", { ...team, name: "A", personIds: ["user_nobody"] }),
      await send(ada, inShop("/teams"), "POST", { ...team, name: "A", projectIds: ["gone"] }),
      await send(bob, inShop("/teams"), "POST", { ...team, name: "A" })
    ]

    expect(answers.map(({ status }) => status)).toEqual([409, 400, 409, 409, 403])
    expect(await answers[0]!.json()).toEqual({ message: "There is already a team called design." })
  })

  it("only gives a name to one of two teams that are made at once", async () => {
    const ada = await signInAs("ada")
    const make = (name: string) => send(ada, inShop("/teams"), "POST", { name, personIds: [], projectIds: [] })
    const addTeam = records.addTeam.bind(records)
    const meanwhile: Response[] = []

    vi.spyOn(records, "addTeam").mockImplementationOnce(async (team) => {
      meanwhile.push(await make("MOBILE"))

      return addTeam(team)
    })

    expect((await make("Mobile")).status).toBe(200)
    expect(meanwhile.map(({ status }) => status)).toEqual([409])
    expect((await make("MOBILE")).status).toBe(409)
  })

  it("renames a team, but not to a name that is taken", async () => {
    const ada = await signInAs("ada")

    expect((await send(ada, inTeam(design), "PATCH", { name: "Payments" })).status).toBe(409)
    // Its own name isn't taken.
    expect((await send(ada, inTeam(design), "PATCH", { name: "DESIGN" })).status).toBe(200)
    expect(await readTeam(ada, design)).toMatchObject({ name: "DESIGN" })
  })

  it("lets people in and out, and everyone can leave", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const bobId = (await findInvited(ada, "bob")).id
    const adaId = (await findInvited(ada, "ada")).id
    const plans = (await (await send(ada, inShop("/organization/projects"))).json())[0].id

    const seesPlans = async () =>
      (await readTeam(bob, payments)).projects?.some(({ id }: { id: string }) => id === plans)

    expect(await seesPlans()).toBeUndefined()
    expect((await send(ada, inTeam(`${payments}/people`), "POST", { personIds: [bobId, adaId] })).status).toBe(200)
    expect((await send(ada, inTeam(`${payments}/people`), "POST", { personIds: [bobId] })).status).toBe(200)
    expect(await seesPlans()).toBe(true)

    expect((await send(bob, inTeam(`${payments}/people/${adaId}`), "DELETE")).status).toBe(403)
    expect((await send(bob, inTeam(`${payments}/people/${bobId}`), "DELETE")).status).toBe(200)
    expect(await seesPlans()).toBeUndefined()
    expect((await send(ada, inTeam(`${payments}/people/${adaId}`), "DELETE")).status).toBe(200)
    expect(await readTeam(ada, payments)).toMatchObject({ people: [] })

    // Someone who is only invited isn't in the organization yet.
    await invite(ada, ["kim"])
    const { id } = await findInvited(ada, "kim")
    expect((await send(ada, inTeam(`${payments}/people`), "POST", { personIds: [id] })).status).toBe(409)
    expect((await send(ada, inTeam(`${payments}/people`), "POST", { personIds: [] })).status).toBe(400)
  })

  it("gives a team projects, and takes them away", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const plans = (await (await send(ada, inShop("/organization/projects"))).json())[0].id
    const path = inTeam(`${design}/projects`)

    expect((await send(ada, path, "POST", { projectIds: [plans, shop] })).status).toBe(200)
    expect(await readTeam(bob, design)).toMatchObject({
      projects: [{ name: "plans", isOnlyHere: false }, { id: shop }]
    })
    expect((await send(ada, `${path}/${plans}`, "DELETE")).status).toBe(200)
    expect(await readTeam(bob, design)).toMatchObject({ projects: [{ id: shop }] })

    const answers = [
      await send(ada, path, "POST", { projectIds: ["gone"] }),
      await send(ada, `${path}/${shop}`, "PATCH", { approval: "must" }),
      await send(bob, path, "POST", { projectIds: [plans] }),
      await send(bob, `${path}/${shop}`, "DELETE")
    ]

    expect(answers.map(({ status }) => status)).toEqual([409, 501, 403, 403])
  })

  it.each([
    ["admins", 404],
    ["everyone", 200]
  ])("leaves the projects of a deleted team to %s", async (opensTo, status) => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    const plans = (await (await send(ada, inShop("/organization/projects"))).json())[0].id
    // This one also has another team, so nobody opens it to everyone.
    const shared = await addProject("shared", contoso, false)
    await records.addTeamProjects(contoso, payments, [shared])
    await records.addTeam({ organizationId: contoso, name: "Others", projects: [shared] })

    expect((await send(bob, inTeam(payments), "DELETE", { opensTo })).status).toBe(403)
    expect((await send(ada, inTeam(payments), "DELETE", {})).status).toBe(400)
    expect((await send(ada, inTeam(payments), "DELETE", { opensTo })).status).toBe(200)

    expect((await send(ada, inTeam(payments))).status).toBe(404)
    expect((await send(bob, `/projects/${plans}/api/teams`)).status).toBe(status)
    const bobId = (await findInvited(ada, "bob")).id

    const open = async (id: string) =>
      (await records.findGrants(id, { id: bobId, email: emailOf("bob") }))?.isInAudience

    expect(await open(plans)).toBe(status === 200)
    expect(await open(shared)).toBe(false)
  })

  it("also leaves the projects of a deleted team that could open every project", async () => {
    const ada = await signInAs("ada")
    const all = await records.addTeam({ organizationId: contoso, name: "All", hasAllProjects: true })
    const secret = await addProject("secret", contoso, false)

    expect(await readTeam(ada, all)).toMatchObject({
      hasAllProjects: true,
      projects: expect.arrayContaining([
        expect.objectContaining({ id: secret, isOnlyHere: true }),
        expect.objectContaining({ id: shop, isOnlyHere: false })
      ])
    })

    await send(ada, inTeam(all), "DELETE", { opensTo: "everyone" })
    expect(await records.findProject(secret)).toMatchObject({ isOpenToEveryone: true })
  })

  it("finds people in the organization by name", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    await invite(ada, ["bobby"])
    const plans = (await (await send(ada, inShop("/organization/projects"))).json())[0].id

    const find = async (project: string, text: string, browser = bob) =>
      (await send(browser, `/projects/${project}/api/people?text=${text}`)).json()

    expect(await find(shop, "BO")).toMatchObject({
      people: [{ name: "bob", email: emailOf("bob"), canOpenProject: true }],
      groups: [],
      count: 1
    })
    expect(await find(shop, "")).toMatchObject({ people: [{ name: "ada" }, { name: "bob" }], count: 2 })
    expect(await find(plans, "", ada)).toMatchObject({ people: [{ canOpenProject: true }, { canOpenProject: false }] })
  })
})

describe("guests", () => {
  let plans: string

  const change = (browser: Browser, id: string, choices: Body) =>
    send(browser, inShop(`/organization/people/${id}`), "PATCH", choices)

  const remove = (browser: Browser, id: string) => send(browser, inShop(`/organization/people/${id}`), "DELETE")

  /** What Refracto's own database says. The dashboard asks it about everything in a project. */
  const canOpen = async (project: string, name: string) => {
    const [account] = (await workos.userManagement.listUsers({ email: emailOf(name) })).data
    const grants = await records.findGrants(project, { id: account!.id, email: emailOf(name) })

    return grants?.guestRole ?? null
  }

  async function join(ada: Browser, name: string, choices: Body = {}) {
    expect((await invite(ada, [name], { projectId: plans, ...choices })).status).toBe(200)
    const token = await readToken(name)
    const browser = await signIn(openBrowser(), emailOf(name), linkOf(token))
    expect((await accept(browser, token)).status).toBe(200)

    return browser
  }

  /** The real WorkOS refuses this, and its stand-in doesn't. */
  const refuseAccounts = () =>
    vi
      .spyOn(workos.userManagement, "sendInvitation")
      .mockRejectedValue(
        new GenericServerException(400, "User already exists.", { code: "user_already_exists" }, "request")
      )

  beforeEach(async () => {
    const { projects } = await records.findOrganizations({ id: "nobody", email: "" }, [
      (await records.findProject(shop))!.workosOrganizationId
    ])

    plans = projects.find(({ name }) => name === "plans")!.id
  })

  it("can open one project once they have joined, and nothing else of the organization", async () => {
    const ada = await signInAs("ada")
    expect((await invite(ada, ["kim"], { projectId: plans, role: "viewer" })).status).toBe(200)

    expect(await findInvited(ada, "kim")).toMatchObject({
      name: null,
      role: "viewer",
      guestOf: { id: plans, name: "plans" },
      joinedAt: null,
      expiresAt: expect.any(String)
    })

    const token = await readToken("kim")
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(token))
    expect(await canOpen(plans, "kim")).toBeNull()
    expect(await readOptions(kim, token)).toMatchObject({
      invitation: { state: "open", organization: "Contoso", project: "plans" }
    })
    expect((await accept(kim, token)).status).toBe(200)

    expect(await canOpen(plans, "kim")).toBe("viewer")
    expect(await canOpen(shop, "kim")).toBeNull()
    expect((await send(kim, `/projects/${plans}/api/organization/people`)).status).toBe(404)
    expect(
      (await workos.userManagement.listOrganizationMemberships({ userId: (await findInvited(ada, "kim")).id })).data
    ).toEqual([])
    expect(await findInvited(ada, "kim")).toMatchObject({
      name: emailOf("kim"),
      teams: [],
      guestOf: { id: plans, name: "plans" },
      joinedAt: expect.any(String),
      expiresAt: null
    })
    expect((await invite(ada, ["kim"])).status).toBe(409)
  })

  it("get another role, but no team, and aren't admins", async () => {
    const ada = await signInAs("ada")
    await join(ada, "kim")
    await invite(ada, ["zoe"], { projectId: plans })
    const [kim, zoe] = [await findInvited(ada, "kim"), await findInvited(ada, "zoe")]

    for (const { id } of [kim, zoe]) {
      expect((await change(ada, id, { role: "admin" })).status).toBe(409)
      expect((await change(ada, id, { teamIds: [design] })).status).toBe(409)
      expect((await change(ada, id, { role: "viewer" })).status).toBe(200)
    }

    expect(await canOpen(plans, "kim")).toBe("viewer")
    expect(await findInvited(ada, "zoe")).toMatchObject({ role: "viewer", guestOf: { id: plans } })
  })

  it.each([true, false])("become members, also when an admin decides it before they join: %s", async (isBefore) => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"], { projectId: plans, role: "viewer" })
    const token = await readToken("kim")
    const kim = await signIn(openBrowser(), emailOf("kim"), linkOf(token))

    const joining = () => accept(kim, token)
    const makingMember = async () => change(ada, (await findInvited(ada, "kim")).id, { isGuest: false })
    const [first, second] = isBefore ? [makingMember, joining] : [joining, makingMember]

    expect((await first()).status).toBe(200)
    expect((await second()).status).toBe(200)

    expect(await findInvited(ada, "kim")).toMatchObject({ role: "viewer", guestOf: null, expiresAt: null })
    expect((await send(kim, inShop("/organization"))).status).toBe(200)
    // Members need a team for this one.
    expect(await canOpen(plans, "kim")).toBeNull()
  })

  it("lose the project when an admin removes them, or takes the invitation back", async () => {
    const ada = await signInAs("ada")
    await join(ada, "kim")
    await invite(ada, ["zoe"], { projectId: plans })
    const token = await readToken("zoe")
    const zoe = await signIn(openBrowser(), emailOf("zoe"), linkOf(token))

    expect((await remove(ada, (await findInvited(ada, "kim")).id)).status).toBe(200)
    expect((await remove(ada, (await findInvited(ada, "zoe")).id)).status).toBe(200)

    expect(await canOpen(plans, "kim")).toBeNull()
    expect((await accept(zoe, token)).status).toBe(410)
    expect(await canOpen(plans, "zoe")).toBeNull()
    expect(namesIn(await listPeople(ada))).toEqual(["ada", "bob"])
  })

  it("need an email that WorkOS doesn't send when they have an account", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["zoe"], { projectId: plans })
    await signIn(openBrowser(), emailOf("zoe"), linkOf(await readToken("zoe")))
    refuseAccounts()

    const answers = [
      await invite(ada, ["kim"], { projectId: plans }),
      await send(ada, inShop(`/organization/people/${(await findInvited(ada, "zoe")).id}/invitation`), "POST")
    ]

    expect(answers.map(({ status }) => status)).toEqual([501, 501])
    expect(namesIn(await listPeople(ada))).toEqual([emailOf("zoe"), "ada", "bob"])
  })

  it("stay out of the list for people who can't open their project, and go with it", async () => {
    const [ada, bob] = [await signInAs("ada"), await signInAs("bob")]
    await join(ada, "kim")
    await invite(ada, ["zoe"], { projectId: plans })

    expect(namesIn(await listPeople(ada))).toEqual([emailOf("zoe"), "ada", "bob", emailOf("kim")])
    expect(namesIn(await listPeople(bob))).toEqual(["bob", "ada"])

    await records.deleteProject(plans)
    expect(namesIn(await listPeople(ada))).toEqual(["ada", "bob"])
  })
})
