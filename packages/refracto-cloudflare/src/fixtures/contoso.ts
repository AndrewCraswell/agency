import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { hashBytes } from "@better-apps/refracto/hash"
import { createEmulator } from "@workos/emulate"
import { comments } from "../comments.ts"
import { connectWorkos } from "../connectWorkos.ts"
import { createOrganization } from "../createOrganization.ts"
import { fingerprintWith } from "../fingerprint.ts"
import { hostedProjects } from "../hostedProjects.ts"
import { notices } from "../notices.ts"
import { organizationPages } from "../organizationPages.ts"
import { organizationRecords } from "../organizationRecords.ts"
import { projectPeople } from "../projectPeople.ts"
import { r2Binding } from "../r2Binding.ts"
import { reviewers } from "../reviewers.ts"
import { runRows } from "../runRows.ts"
import type { Reviewer } from "../signIn.ts"
import { workosMembers } from "../workosMembers.ts"
import { accountAt } from "./accounts.ts"
import { memoryBucket } from "./memoryBucket.ts"
import { memoryDatabase } from "./memoryDatabase.ts"
import { memoryMessenger } from "./memoryMessenger.ts"
import { repositoriesWith } from "./repositories.ts"
import { run } from "./shopRun.ts"

const ORIGIN = "https://refracto.example.com"

/** One pixel. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
)

export const IMAGE = hashBytes(PNG)

/** Everyone can push to every repository, so only roles count. `onCommit` hears about each approval. */
const forgeWith = (onCommit: () => void): RepositoryHost => ({
  name: "Forge",
  address: "forge.example",
  readAccess: async () => ({ canRead: true, canPush: true, isPrivate: true }),
  checkProof: async () => null,
  files: () => ({
    list: async () => [],
    read: async (_commit, paths) => paths.map(() => null),
    findNewestCommit: async () => "abc",
    commit: async () => {
      onCommit()

      return { isSaved: true, commit: "abc" }
    }
  }),
  findPullRequests: async () => new Map(),
  proposals: () => ({ find: async () => null, open: async () => ({ kind: "branchRefused" }) }),
  workflowRuns: () => {
    throw new Error("Nothing here starts a run.")
  },
  repositories: () => repositoriesWith()
})

export const emailOf = (name: string) => `${name}@contoso.example`
export const me = (name: string) => ({ id: emailOf(name), name, email: emailOf(name) })

/** Someone who has never said their name goes by their address. */
export const NAMELESS = "nora"

const accountNameOf = (name: string) => (name === NAMELESS ? emailOf(name) : name)

function toShopRun(change: Partial<RunRecord> = {}): RunRecord {
  const [story] = run.results

  return {
    ...run,
    pullRequest: { number: 7, url: "https://forge.example/7", title: "New buttons" },
    results: [
      {
        ...story!,
        outcome: {
          status: "captured",
          visual: { status: "new", image: IMAGE, previous: null },
          accessibility: { status: "off" },
          content: null
        }
      }
    ],
    ...change
  }
}

/** What the tests of a project's pages work with. */
export type Contoso = Awaited<ReturnType<typeof openContoso>>

/**
 * Opens the dashboard of an organization with Ada, who is its admin, Bob, who reviews, and Cleo, who can only look. Everyone
 * can open the project `shop`, and only Ada can open `plans`.
 */
export async function openContoso() {
  const roles = ["admin", "reviewer", "viewer"].map((slug) => ({ slug, name: slug }))
  const emulator = await createEmulator({ port: 0, seed: { roles } })

  const workos = connectWorkos({
    clientId: "client",
    apiKey: emulator.apiKey,
    server: { apiHostname: "localhost", port: Number(new URL(emulator.url).port), https: false }
  })

  const database = await memoryDatabase()
  const records = organizationRecords(database)
  const saved = comments(database)
  const people = new Map<string, string>()
  let commitCount = 0
  let isForgeDown = false

  const forge = forgeWith(() => {
    if (isForgeDown) {
      throw new Error("The forge isn’t answering.")
    }

    commitCount += 1
  })

  const objects = r2Binding(memoryBucket())
  const messenger = memoryMessenger()
  const told = notices({ messenger, database, comments: saved, members: workosMembers(workos), records })

  const projects = hostedProjects({
    hideAddress: fingerprintWith("only-for-this-test"),
    objects,
    records,
    members: workosMembers(workos),
    hosts: new Map([[forge.address, forge]]),
    findDomain: async () => null,
    comments: saved,
    reviewers: reviewers(database),
    rows: runRows(database),
    openPeople: projectPeople({ workos, records }),
    notices: told
  })

  async function addPerson(name: string, roleSlug?: string): Promise<string> {
    const { id } = await workos.userManagement.createUser({
      email: emailOf(name),
      firstName: name === NAMELESS ? undefined : name,
      emailVerified: true
    })

    people.set(name, id)
    await records.savePerson({ id, name: accountNameOf(name) })

    if (roleSlug) {
      const { data } = await workos.organizations.listOrganizations()
      await workos.userManagement.createOrganizationMembership({ organizationId: data[0]!.id, userId: id, roleSlug })
    }

    return id
  }

  const contoso = await createOrganization({ workos, records, name: "Contoso", founderId: await addPerson("ada") })

  /** Lets someone from outside into one project. */
  async function addGuest(name: string, projectId: string, role: "reviewer" | "viewer" = "viewer"): Promise<string> {
    const id = await addPerson(name)
    const invitation = { id: `invitation_${name}`, organizationId: contoso, teamIds: [] }
    await records.saveInvitation({
      ...invitation,
      email: emailOf(name),
      role,
      projectId,
      invitedBy: "ada",
      expiresAt: new Date("2100-01-01")
    })
    await records.acceptInvitation(invitation, { id, name, email: emailOf(name) })

    return id
  }

  const objectsOf = (project: string) => projectObjects(objects, { organization: contoso, project })

  const saveRun = (change: Partial<RunRecord> = {}, project: string) =>
    runsIn(objectsOf(project)).saveRun(toShopRun(change))

  const loadRun = (id: string, project: string) => runsIn(objectsOf(project)).loadRun(id)

  async function addProject(name: string, isOpenToEveryone: boolean): Promise<string> {
    const place = { host: "forge.example", repositoryId: name, repository: `git/${name}`, folder: "" }
    const id = (await records.addProject({ organizationId: contoso, name, ...place, isOpenToEveryone }))!
    await saveRun({}, id)
    await imagesIn(objectsOf(id)).write(IMAGE, PNG)

    return id
  }

  const site = { forProject: () => ({ isolatesRuns: true, has: async () => false, letIn: async () => "" }) }

  const toReviewer = (name: string): Reviewer => ({
    id: people.get(name)!,
    name: accountNameOf(name),
    email: emailOf(name),
    accounts: accountAt("forge.example", `@${name}`, name)
  })

  /** What goes on after an answer. */
  const later: Promise<void>[] = []

  /** `body` is JSON. */
  async function ask(
    name: string,
    path: string,
    method: string,
    body: string | undefined,
    project: string
  ): Promise<Response> {
    const pages = await projects.findPages(project, site)
    const request = new Request(`${ORIGIN}/api${path}`, body === undefined ? { method } : { method, body })

    return pages!.answer(request, toReviewer(name), (work) => {
      later.push(work)
    })
  }

  /** What someone asks about their notifications, once everything that happened has arrived. */
  async function askNotices(name: string, path = "", body?: string): Promise<Response> {
    await Promise.all(later)
    const request = new Request(`${ORIGIN}/api/notifications${path}`, body ? { method: "POST", body } : {})
    const answer = await told.answer(request, { person: toReviewer(name), openId: shop, doLater: () => undefined })

    return answer!
  }

  const organization = organizationPages({
    workos,
    records,
    members: workosMembers(workos),
    settleRuns: (places, admin) => projects.settleRuns(places, admin, site)
  })

  /** Ada removes someone from the organization. Without an account at the forge, she can't approve anything. */
  async function removeFromOrganization(name: string, { hasAccount = true } = {}): Promise<Response> {
    const request = new Request(`${ORIGIN}/api/organization/people/${people.get(name)!}`, { method: "DELETE" })
    const ada = toReviewer("ada")
    const answer = await organization.answer(request, hasAccount ? ada : { ...ada, accounts: new Map() }, shop)

    return answer!
  }

  await addPerson("bob", "reviewer")
  await addPerson("cleo", "viewer")
  const shop = await addProject("shop", true)
  const plans = await addProject("plans", false)

  return {
    workos,
    database,
    records,
    saved,
    people,
    contoso,
    shop,
    plans,
    addPerson,
    addGuest,
    saveRun,
    loadRun,
    ask,
    askNotices,
    messenger,
    removeFromOrganization,
    countCommits: () => commitCount,
    setForgeDown: (isDown: boolean) => {
      isForgeDown = isDown
    },
    close: () => emulator.close()
  }
}
