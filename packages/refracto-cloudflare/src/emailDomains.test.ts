import type { OrganizationDetails } from "@better-apps/refracto/review/model"
import { DomainDataState, OrganizationDomainState, type WorkOS } from "@workos-inc/node"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { createOrganization } from "./createOrganization.ts"
import { findOwnDomain } from "./emailDomains.ts"
import {
  openBrowser,
  startOrganizationDashboard,
  type Body,
  type Browser,
  type OrganizationDashboard
} from "./fixtures/organizationDashboard.ts"

const DOMAIN = "contoso.example"

let app: OrganizationDashboard
let workos: WorkOS
let contoso: string
let shop: string

const emailOf = (name: string) => `${name}@${DOMAIN}`
const signIn = (name: string) => app.signIn(openBrowser(), emailOf(name))
const inShop = (path: string) => `/projects/${shop}/api${path}`

const send = (browser: Browser, path: string, method?: string, body?: Body) =>
  app.send(browser, inShop(`/organization${path}`), method, body)

const statusOf = async (answer: Promise<Response>) => (await answer).status
const readSettings = async (browser: Browser): Promise<OrganizationDetails> => (await send(browser, "")).json()

const listOffers = async (browser: Browser) =>
  (await (await app.send(browser, "/api/new-organization")).json()).organizations

const join = (browser: Browser, id: string) => app.send(browser, `/api/organizations/${id}/join`, "POST")

/** As WorkOS does once it has found the record, or has given up. */
async function setDomain(organization: string, state: DomainDataState) {
  await workos.organizations.updateOrganization({
    organization: await app.findWorkosId(organization),
    domainData: [{ domain: DOMAIN, state }]
  })
}

const foundOrganization = async (name: string, founder: string) =>
  createOrganization({
    workos,
    records: app.records,
    name,
    founderId: await app.addPerson(founder, `${founder}@example.com`)
  })

beforeEach(async () => {
  app = await startOrganizationDashboard()
  workos = app.workos
  contoso = await createOrganization({
    workos,
    records: app.records,
    name: "Contoso",
    founderId: await app.addPerson("ada", emailOf("ada"))
  })
  await app.addPerson("bob", emailOf("bob"), { organization: contoso, roleSlug: "reviewer" })
  shop = await app.addProject("shop", contoso, true)
})

afterEach(async () => {
  vi.restoreAllMocks()
  await app.close()
})

describe("the settings of an organization", () => {
  it("changes the name, and what new people can do", async () => {
    const ada = await signIn("ada")
    expect(await readSettings(ada)).toMatchObject({ name: "Contoso", newPeopleRole: "reviewer", canChange: true })

    expect(await statusOf(send(ada, "", "PATCH", { name: " Contoso Group " }))).toBe(200)
    expect(await statusOf(send(ada, "", "PATCH", { newPeopleRole: "viewer" }))).toBe(200)

    expect(await readSettings(ada)).toMatchObject({ name: "Contoso Group", newPeopleRole: "viewer" })
    expect(await workos.organizations.getOrganization(await app.findWorkosId(contoso))).toMatchObject({
      name: "Contoso Group"
    })
  })

  it("refuses what it can't be", async () => {
    const ada = await signIn("ada")
    const refused: Body[] = [{}, { name: " " }, { name: "x".repeat(101) }, { newPeopleRole: "admin" }]
    const answers = await Promise.all(refused.map((change) => statusOf(send(ada, "", "PATCH", change))))

    expect(answers).toEqual([400, 400, 400, 400])
  })

  it("only changes for admins", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    const bob = await signIn("bob")

    const answers = await Promise.all([
      statusOf(send(bob, "", "PATCH", { name: "Bob’s" })),
      statusOf(send(bob, "/domains", "POST", { name: "bob.example" })),
      statusOf(send(bob, `/domains/${DOMAIN}/check`, "POST")),
      statusOf(send(bob, `/domains/${DOMAIN}`, "DELETE"))
    ])

    expect(answers).toEqual([403, 403, 403, 403])
    expect(await readSettings(bob)).toMatchObject({ name: "Contoso", canChange: false, domains: [{ name: DOMAIN }] })
  })
})

describe("the domains of an organization", () => {
  it("shows the record of a new one until WorkOS finds it", async () => {
    const ada = await signIn("ada")
    const added = await (await send(ada, "/domains", "POST", { name: DOMAIN })).json()
    const record = { name: DOMAIN, value: expect.stringMatching(/^verification_token=\w+$/) }

    expect(added).toEqual({ name: DOMAIN, state: "waiting", checkedAt: null, record, isShared: false })
    expect((await readSettings(ada)).domains).toEqual([added])
    // Nobody can do anything with it but an admin.
    expect((await readSettings(await signIn("bob"))).domains).toEqual([])

    await setDomain(contoso, DomainDataState.Verified)
    expect((await readSettings(ada)).domains).toEqual([
      { name: DOMAIN, state: "verified", checkedAt: null, record: null, isShared: false }
    ])
  })

  it("keeps the record while WorkOS still looks for it, and gets a new one after that", async () => {
    const ada = await signIn("ada")
    const { record } = await (await send(ada, "/domains", "POST", { name: DOMAIN })).json()
    const check = async () => (await send(ada, `/domains/${DOMAIN}/check`, "POST")).json()
    expect(await check()).toMatchObject({ state: "waiting", record })

    const organization = await workos.organizations.getOrganization(await app.findWorkosId(contoso))
    const domains = organization.domains.map((domain) => ({ ...domain, state: OrganizationDomainState.Failed }))
    vi.spyOn(workos.organizations, "getOrganization").mockResolvedValue({ ...organization, domains })

    expect((await readSettings(ada)).domains).toMatchObject([
      { state: "notFound", checkedAt: expect.any(String), record }
    ])
    const checked = await check()
    expect(checked).toMatchObject({ state: "waiting", checkedAt: null })
    expect(checked.record.value).not.toBe(record.value)
  })

  it("refuses one that it has already, and one where anyone can get an address", async () => {
    const ada = await signIn("ada")
    const add = (name: string) => statusOf(send(ada, "/domains", "POST", { name }))

    expect(await add(DOMAIN)).toBe(200)
    expect([await add(DOMAIN), await add("gmail.com"), await add("yahoo.co.uk"), await add("contoso")]).toEqual([
      409, 400, 400, 400
    ])
  })

  it("removes one, and keeps everyone who joined with it", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    const ada = await signIn("ada")
    await app.addPerson("kim", emailOf("kim"))
    const kim = await signIn("kim")

    expect(await statusOf(send(ada, `/domains/${DOMAIN}`, "DELETE"))).toBe(200)
    expect(await statusOf(send(ada, `/domains/${DOMAIN}`, "DELETE"))).toBe(404)
    expect(await statusOf(send(ada, `/domains/${DOMAIN}/check`, "POST"))).toBe(404)
    expect((await readSettings(kim)).domains).toEqual([])
  })

  it("finds the one that new people can join with", async () => {
    const id = await app.findWorkosId(contoso)
    await setDomain(contoso, DomainDataState.Pending)
    expect(await findOwnDomain(workos, id)).toBeNull()

    await setDomain(contoso, DomainDataState.Verified)
    expect(await findOwnDomain(workos, id)).toBe(DOMAIN)

    vi.spyOn(console, "error").mockReturnValue()
    expect(await findOwnDomain(workos, "org_gone")).toBeNull()
  })
})

describe("someone with the organization's address", () => {
  const roleOf = async (name: string) => {
    const { people } = await (await send(await signIn("ada"), "/people")).json()

    return people.find(({ email }: { email: string }) => email === emailOf(name))?.role ?? null
  }

  it("joins when they sign in, with the role for new people", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    await app.addPerson("kim", emailOf("kim"))
    await signIn("kim")
    await app.records.updateOrganization(contoso, { newPeopleRole: "viewer" })
    await app.addPerson("zoe", emailOf("zoe"))
    const zoe = await signIn("zoe")

    expect([await roleOf("kim"), await roleOf("zoe")]).toEqual(["reviewer", "viewer"])
    expect(await statusOf(send(zoe, ""))).toBe(200)
  })

  it("gets the same role when WorkOS has put them there already", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    await app.addPerson("kim", emailOf("kim"), { organization: contoso, roleSlug: "member" })
    expect(await roleOf("kim")).toBeNull()

    await signIn("kim")
    expect(await roleOf("kim")).toBe("reviewer")
  })

  it("keeps the role that they have", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    await signIn("ada")
    await app.records.updateOrganization(contoso, { newPeopleRole: "viewer" })
    await signIn("bob")

    expect([await roleOf("ada"), await roleOf("bob")]).toEqual(["admin", "reviewer"])
  })

  it("can join when the domain is only verified after they signed in", async () => {
    await app.addPerson("kim", emailOf("kim"))
    const kim = await signIn("kim")
    expect(await listOffers(kim)).toEqual([])
    expect(await statusOf(join(kim, contoso))).toBe(403)

    await setDomain(contoso, DomainDataState.Verified)
    expect(await listOffers(kim)).toEqual([{ id: contoso, name: "Contoso", peopleCount: 2 }])
    expect(await statusOf(join(kim, contoso))).toBe(200)
    expect(await roleOf("kim")).toBe("reviewer")
    expect(await listOffers(kim)).toEqual([])
  })

  it("doesn't join while the domain isn't verified", async () => {
    await setDomain(contoso, DomainDataState.Pending)
    await app.addPerson("kim", emailOf("kim"))
    const kim = await signIn("kim")

    expect(await listOffers(kim)).toEqual([])
    expect(await statusOf(join(kim, contoso))).toBe(403)
    expect(await roleOf("kim")).toBeNull()
  })

  it("chooses between several organizations, also when WorkOS has put them into one", async () => {
    const fabrikam = await foundOrganization("Fabrikam", "eve")
    await setDomain(contoso, DomainDataState.Verified)
    await setDomain(fabrikam, DomainDataState.Verified)
    await app.addPerson("kim", emailOf("kim"), { organization: contoso, roleSlug: "member" })
    const kim = await signIn("kim")

    expect(await listOffers(kim)).toEqual([
      { id: contoso, name: "Contoso", peopleCount: 2 },
      { id: fabrikam, name: "Fabrikam", peopleCount: 1 }
    ])
    expect(await statusOf(send(kim, ""))).toBe(404)

    await join(kim, contoso)
    expect(await statusOf(send(kim, ""))).toBe(200)
    expect((await readSettings(await signIn("ada"))).domains).toMatchObject([{ name: DOMAIN, isShared: true }])
  })

  it("stays out after an admin removed them, until someone invites them", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    const ada = await signIn("ada")
    await app.addPerson("kim", emailOf("kim"))

    const id = (await (await send(ada, "/people")).json()).people.find(
      ({ email }: { email: string }) => email === emailOf("bob")
    ).id

    expect(await statusOf(send(ada, `/people/${id}`, "DELETE"))).toBe(200)
    const bob = await signIn("bob")

    expect(await listOffers(bob)).toEqual([])
    expect(await statusOf(join(bob, contoso))).toBe(403)
    expect(await statusOf(send(bob, ""))).toBe(404)
  })

  it("only gets what an admin chose for them, as a guest or with an invitation", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    const ada = await signIn("ada")
    await app.addPerson("kim", emailOf("kim"))
    await app.addPerson("zoe", emailOf("zoe"))
    await app.records.inviteGuest(shop, emailOf("kim"), "viewer")
    await send(ada, "/people", "POST", { emails: [emailOf("zoe")], role: "viewer", teamIds: [], projectId: null })
    const browsers = await Promise.all([signIn("kim"), signIn("zoe")])

    expect(await Promise.all(browsers.map(listOffers))).toEqual([[], []])
    expect(await Promise.all(browsers.map((browser) => statusOf(join(browser, contoso))))).toEqual([403, 403])
    expect(await Promise.all(browsers.map((browser) => statusOf(send(browser, ""))))).toEqual([404, 404])
  })

  it("stays out after someone switched them off at WorkOS", async () => {
    await setDomain(contoso, DomainDataState.Verified)
    const id = await app.addPerson("kim", emailOf("kim"))
    const organizationId = await app.findWorkosId(contoso)
    const place = await workos.userManagement.createOrganizationMembership({ organizationId, userId: id })
    await workos.userManagement.deactivateOrganizationMembership(place.id)
    const kim = await signIn("kim")

    expect(await listOffers(kim)).toEqual([])
    expect(await statusOf(join(kim, contoso))).toBe(403)
  })
})

it("lets people with another address look when someone put them there at WorkOS", async () => {
  await app.addPerson("eve", "eve@example.com", { organization: contoso, roleSlug: "member" })
  const eve = await app.signIn(openBrowser(), "eve@example.com")

  expect(await listOffers(eve)).toEqual([])
  expect(await readSettings(eve)).toMatchObject({ canChange: false })
})

it("still signs people in when nobody can find their organization", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  vi.spyOn(workos.organizations, "listOrganizations").mockRejectedValue(new Error("WorkOS isn't answering"))
  const bob = await signIn("bob")

  expect(await statusOf(app.send(bob, "/api/new-organization"))).toBe(503)
  expect(await statusOf(send(bob, "/people"))).toBe(200)
})
