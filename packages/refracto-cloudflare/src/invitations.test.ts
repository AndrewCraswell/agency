import type { CompanyPeople } from "@better-apps/refracto/review/model"
import type { WorkOS } from "@workos-inc/node"
import { createEmulator, type Emulator } from "@workos/emulate"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { companyPages } from "./companyPages.ts"
import { companyRecords, type CompanyRecords } from "./companyRecords.ts"
import { connectWorkos } from "./connectWorkos.ts"
import { createCompany } from "./createCompany.ts"
import { createDashboard } from "./dashboard.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { newCompanies } from "./newCompanies.ts"
import { workosMembers } from "./workosMembers.ts"
import { workosSignIn } from "./workosSignIn.ts"

const ADDRESS = "https://refracto.example.com"
const DAY_MS = 24 * 60 * 60_000
const CHOICES = { role: "reviewer", teamIds: [], projectId: null } as const

let emulator: Emulator
let workos: WorkOS
let records: CompanyRecords
let dashboard: ReturnType<typeof createDashboard>

let contoso: string
let shop: string
let design: string
let payments: string

/** What a page sends. */
type Body = Readonly<Record<string, string | null | readonly string[]>>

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
  send(browser, inShop("/company/people"), "POST", { emails: names.map(emailOf), ...CHOICES, ...choices })

async function listPeople(browser: Browser): Promise<CompanyPeople> {
  const answer = await send(browser, inShop("/company/people"))
  expect(answer.status).toBe(200)

  return answer.json()
}

const namesIn = ({ people }: CompanyPeople) => people.map(({ name, email }) => name ?? email)

const findInvited = async (browser: Browser, name: string) =>
  (await listPeople(browser)).people.find(({ email }) => email === emailOf(name))!

/** From the newest email to this person. */
async function readToken(name: string): Promise<string> {
  const { data } = await workos.userManagement.listInvitations({ email: emailOf(name) })
  const newest = data.find(({ state }) => state === "pending") ?? data[0]!

  return newest.token
}

const readOptions = async (browser: Browser, token: string) =>
  (await send(browser, `/api/new-company?invitation=${token}`)).json()

const accept = (browser: Browser, token: string) => send(browser, `/api/invitations/${token}/accept`, "POST")

beforeEach(async () => {
  const roles = ["admin", "reviewer", "viewer"].map((slug) => ({ slug, name: slug }))
  emulator = await createEmulator({ port: 0, seed: { roles } })
  workos = connectTo(emulator)
  records = companyRecords(await memoryDatabase())
  contoso = await createCompany({ workos, records, name: "Contoso", founderId: await addPerson("ada") })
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
    companies: newCompanies({ workos, records }),
    company: companyPages({ workos, records, members })
  })
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await emulator.close()
})

it("brings someone without an account from their email into the company and its teams", async () => {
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

  expect(opened.headers.get("location")).toBe(`${ADDRESS}/companies/new?invitation=${token}`)
  expect(await readOptions(kim, token)).toEqual({
    invitation: { state: "open", id: token, company: "Contoso", invitedBy: "ada", role: "viewer" },
    companies: []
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
  expect((await send(kim, inShop("/company"))).status).toBe(200)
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

  expect((await send(kim, inShop("/company"))).status).toBe(404)
  expect((await accept(kim, await readToken("kim"))).status).toBe(200)
  expect((await send(kim, inShop("/company"))).status).toBe(200)
})

it("keeps an invitation for its own address, whoever tries it first", async () => {
  await addPerson("eve")
  await invite(await signInAs("ada"), ["kim"])
  const token = await readToken("kim")
  const eve = await signIn(openBrowser(), emailOf("eve"), linkOf(token))

  expect(await readOptions(eve, token)).toEqual({
    invitation: { state: "forSomeoneElse", company: "Contoso" },
    companies: []
  })
  const refused = await accept(eve, token)
  expect(refused.status).toBe(403)
  expect(await refused.json()).toEqual({ message: "This invitation isn’t for eve@contoso.example." })
  expect((await send(eve, inShop("/company"))).status).toBe(404)

  // The page for the wrong account leads back to itself.
  const kim = await signIn(openBrowser(), emailOf("kim"), `/companies/new?invitation=${token}`)
  expect((await accept(kim, token)).status).toBe(200)
})

it.each(["nothing", "..%2Forganizations"])(
  "says that an invitation has expired when nobody knows it: %s",
  async (token) => {
    await addPerson("kim")
    const kim = await signInAs("kim")

    expect(await readOptions(kim, token)).toEqual({ invitation: { state: "expired" }, companies: [] })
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
  expect((await send(bob, inShop("/company"))).status).toBe(404)

  expect((await accept(bob, token)).status).toBe(200)
  expect((await send(bob, inShop("/company"))).status).toBe(200)
})

describe("the list of people", () => {
  it("has everyone who was invited first, then the person who is looking", async () => {
    const ada = await signInAs("ada")
    const bob = await signInAs("bob")
    await invite(ada, ["zoe", "kim"], { teamIds: [design, payments] })

    const forAda = await listPeople(ada)
    expect(namesIn(forAda)).toEqual([emailOf("kim"), emailOf("zoe"), "ada", "bob"])
    expect(forAda).toMatchObject({ company: "Contoso", canChange: true })
    expect(forAda.people[0]!.teams.map(({ name }) => name)).toEqual(["Design", "Payments"])

    const forBob = await listPeople(bob)
    expect(namesIn(forBob)).toEqual([emailOf("kim"), emailOf("zoe"), "bob", "ada"])
    expect(forBob.canChange).toBe(false)
    // Bob can't open what the other team has, so its name stays away from him.
    expect(forBob.people[0]!.teams.map(({ name }) => name)).toEqual(["Design"])
  })

  it("stays closed for everyone outside the company", async () => {
    await addPerson("eve")
    await records.inviteGuest(shop, emailOf("eve"), "reviewer")
    const eve = await signInAs("eve")
    const paths = ["/company", "/company/people", "/company/projects", "/teams"]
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
    company: "Contoso",
    canChange: true,
    teams: [
      { id: design, name: "Design", isMine: false, people: [{ name: "bob" }], peopleCount: 1, projectCount: 1 },
      { id: payments, name: "Payments", isMine: false, people: [], peopleCount: 0, projectCount: 1 }
    ]
  })
  expect(await read(bob, "/teams")).toMatchObject({ canChange: false, teams: [{ id: design, isMine: true }] })
  expect(await read(ada, "/company/projects")).toMatchObject([{ name: "plans" }, { id: shop, name: "shop" }])
  expect((await send(bob, inShop("/company/projects"))).status).toBe(403)
  expect(await read(bob, "/company")).toMatchObject({ id: contoso, name: "Contoso", domains: [], canChange: false })
})

describe("inviting", () => {
  it("is only for admins", async () => {
    const ada = await signInAs("ada")
    const bob = await signInAs("bob")
    await invite(ada, ["kim"])
    const path = inShop(`/company/people/${(await findInvited(ada, "kim")).id}`)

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
      await invite(ada, ["zoe"], { projectId: shop })
    ]

    expect(answers.map(({ status }) => status)).toEqual([409, 409, 409, 400, 400, 400, 501])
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

    expect((await send(ada, inShop(`/company/people/${before.id}/invitation`), "POST")).status).toBe(200)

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

    expect((await send(later, inShop(`/company/people/${before.id}/invitation`), "POST")).status).toBe(200)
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
    expect((await send(kim, inShop("/company"))).status).toBe(404)

    expect((await send(later, inShop(`/company/people/${before.id}/invitation`), "POST")).status).toBe(200)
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
      expect((await send(ada, inShop(`/company/people/${id}`), "DELETE")).status).toBe(200)
      expect((await send(ada, inShop(`/company/people/${id}`), "DELETE")).status).toBe(404)
    }

    expect(namesIn(await listPeople(ada))).toEqual(["ada", "bob"])
    expect((await accept(kim, kimToken)).status).toBe(410)
    expect((await send(kim, inShop("/company"))).status).toBe(404)
    await addPerson("zoe").catch(() => null)
    const zoe = await signIn(openBrowser(), emailOf("zoe"), linkOf(zoeToken))
    expect((await accept(zoe, zoeToken)).status).toBe(410)
  })

  it("belongs to one company, so an admin of another one can't touch it", async () => {
    const ada = await signInAs("ada")
    await invite(ada, ["kim"])
    const { id } = await findInvited(ada, "kim")
    const fabrikam = await createCompany({ workos, records, name: "Fabrikam", founderId: await addPerson("eve") })
    const rival = await addProject("rival", fabrikam, true)
    const eve = await signInAs("eve")
    const path = `/projects/${rival}/api/company/people/${id}`

    expect((await send(eve, path, "DELETE")).status).toBe(404)
    expect((await send(eve, `${path}/invitation`, "POST")).status).toBe(404)
    expect((await findInvited(ada, "kim")).id).toBe(id)
  })
})

it("answers a broken address as one that doesn't exist", async () => {
  const ada = await signInAs("ada")

  const answers = [
    await send(ada, inShop("/company/people/%zz"), "DELETE"),
    await send(ada, inShop("/company/people/%zz/invitation"), "POST"),
    await send(ada, "/api/invitations/%zz/accept", "POST")
  ]

  expect(answers.map(({ status }) => status)).toEqual([404, 404, 404])
})

it("says that changing someone in the company isn't there yet", async () => {
  const ada = await signInAs("ada")
  const { id } = await findInvited(ada, "bob")

  const answers = [
    await send(ada, inShop(`/company/people/${id}`), "DELETE"),
    await send(ada, inShop(`/company/people/${id}`), "PATCH", { role: "viewer" })
  ]

  expect(answers.map(({ status }) => status)).toEqual([501, 501])
})
