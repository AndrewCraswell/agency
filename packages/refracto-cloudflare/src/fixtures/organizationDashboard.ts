import type { WorkOS } from "@workos-inc/node"
import { createEmulator } from "@workos/emulate"
import { expect } from "vite-plus/test"
import { connectWorkos } from "../connectWorkos.ts"
import { createDashboard } from "../dashboard.ts"
import { newOrganizations } from "../newOrganizations.ts"
import { newPeople } from "../newPeople.ts"
import { organizationPages } from "../organizationPages.ts"
import { organizationRecords } from "../organizationRecords.ts"
import { workosMembers } from "../workosMembers.ts"
import { workosSignIn } from "../workosSignIn.ts"
import { memoryDatabase } from "./memoryDatabase.ts"
import { openBrowser as openBrowserAt } from "./openBrowser.ts"

const ADDRESS = "https://refracto.example.com"

/** What a page sends. */
export type Body = Readonly<Record<string, boolean | string | null | readonly string[]>>

export type Browser = ReturnType<typeof openBrowserAt>

export const openBrowser = () => openBrowserAt(ADDRESS)

export type OrganizationDashboard = Awaited<ReturnType<typeof startOrganizationDashboard>>

/** The dashboard with organizations, next to a WorkOS that only runs for one test. People sign in as they really do. */
export async function startOrganizationDashboard() {
  const roles = ["admin", "reviewer", "viewer", "member"].map((slug) => ({ slug, name: slug }))
  const emulator = await createEmulator({ port: 0, seed: { roles } })

  const connect = (): WorkOS =>
    connectWorkos({
      clientId: "client_refracto",
      apiKey: emulator.apiKey,
      server: { apiHostname: "localhost", port: Number(new URL(emulator.url).port), https: false }
    })

  const workos = connect()
  const records = organizationRecords(await memoryDatabase())
  const people = newPeople({ workos, records })

  const dashboard = createDashboard({
    assets: { fetch: async ({ url }) => new Response(`the file ${new URL(url).pathname}`) },
    signIn: workosSignIn({
      address: ADDRESS,
      workos,
      secret: "a-long-secret-that-only-this-test-knows",
      async onSignIn(person) {
        await Promise.all([records.savePerson(person), people.letIn(person)])
      }
    }),
    findProject: async () => null,
    organizations: newOrganizations({ workos, records }),
    organization: organizationPages({
      workos,
      records,
      members: workosMembers(workos),
      settleRuns: () => Promise.resolve()
    })
  })

  /** Finds an organization at WorkOS by its ID here. */
  async function findWorkosId(organization: string): Promise<string> {
    const { data } = await workos.organizations.listOrganizations()

    return data.find(({ externalId }) => externalId === organization)!.id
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

  return {
    workos,
    /** Another connection, which nothing in a test has changed. */
    connect,
    records,
    dashboard,
    findWorkosId,
    close: () => emulator.close(),

    async addPerson(name: string, email: string, place?: { organization: string; roleSlug: string }): Promise<string> {
      const { id } = await workos.userManagement.createUser({ email, firstName: name, emailVerified: true })

      if (place) {
        const { organization, roleSlug } = place
        const organizationId = await findWorkosId(organization)
        await workos.userManagement.createOrganizationMembership({ organizationId, userId: id, roleSlug })
      }

      return id
    },

    /** As the page for signing in does it, for someone who comes from another page. */
    async signIn(browser: Browser, email: string, page = "/"): Promise<Browser> {
      const sent = await dashboard(browser.toPost("/auth/code", { email, page }))
      expect(sent.status).toBe(204)
      const code = await readCode(email)
      const entered = browser.keepCookies(await dashboard(browser.toPost("/auth/session", { email, code })))
      expect(entered.status).toBe(204)

      return browser
    },

    async send(browser: Browser, path: string, method = "GET", body: Body = {}): Promise<Response> {
      const headers = { "content-type": "application/json", origin: ADDRESS }

      return dashboard(browser.toRequest(path, method === "GET" ? {} : { method, headers, body: JSON.stringify(body) }))
    },

    async addProject(name: string, organizationId: string, isOpenToEveryone: boolean): Promise<string> {
      const place = { host: "github.com", repositoryId: name, repository: `contoso/${name}`, folder: "" }

      return (await records.addProject({ organizationId, name, ...place, isOpenToEveryone }))!
    }
  }
}
