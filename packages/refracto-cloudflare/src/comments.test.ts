import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { hashBytes } from "@better-apps/refracto/hash"
import type { Conversation, PeopleSearch, Picture, ReviewSubmission } from "@better-apps/refracto/review/model"
import type {
  ConversationChange,
  MessageChange,
  NewConversation,
  NewMessage
} from "@better-apps/refracto/review/source"
import type { WorkOS } from "@workos-inc/node"
import { createEmulator, type Emulator } from "@workos/emulate"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { comments, type Comments } from "./comments.ts"
import { connectWorkos } from "./connectWorkos.ts"
import { createOrganization } from "./createOrganization.ts"
import { fingerprintWith } from "./fingerprint.ts"
import { accountAt } from "./fixtures/accounts.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import { run } from "./fixtures/shopRun.ts"
import { hostedProjects } from "./hostedProjects.ts"
import { organizationRecords, type D1Database, type OrganizationRecords } from "./organizationRecords.ts"
import { projectPeople } from "./projectPeople.ts"
import { r2Binding } from "./r2Binding.ts"
import { workosMembers } from "./workosMembers.ts"

const ORIGIN = "https://refracto.example.com"
const MINUTE = 60_000

/** One pixel. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
)

const IMAGE = hashBytes(PNG)
const NEXT_RUN = "2026-01-02"
const PLACE = { changeId: "button--primary", shotId: "default", x: 0.5, y: 0.5, area: null, part: null }
const VERDICTS: ReviewSubmission["verdicts"] = { "button--primary": { default: "approved" } }

/** Everyone can push to every repository, so only roles count. */
const forge: RepositoryHost = {
  name: "Forge",
  address: "forge.example",
  readAccess: async () => ({ canRead: true, canPush: true, isPrivate: true }),
  checkProof: async () => null,
  files: () => ({
    list: async () => [],
    read: async () => "",
    findNewestCommit: async () => null,
    commit: async () => ({ isSaved: true, commit: "abc" })
  }),
  findPullRequests: async () => new Map(),
  proposals: () => ({ find: async () => null, open: async () => ({ kind: "branchRefused" }) }),
  workflowRuns: () => {
    throw new Error("Nothing here starts a run.")
  },
  repositories: () => repositoriesWith()
}

/** What a page sends. */
type Sent = ConversationChange | MessageChange | NewConversation | NewMessage | ReviewSubmission

let emulator: Emulator
let workos: WorkOS
let database: D1Database
let records: OrganizationRecords
let saved: Comments
let projects: ReturnType<typeof hostedProjects>
let people: Map<string, string>
let contoso: string
let shop: string
let plans: string

const ADDRESS = /[^\s"@]@[^\s"@]/

const emailOf = (name: string) => `${name}@contoso.example`
const me = (name: string) => ({ id: emailOf(name), name, email: emailOf(name) })
const someone = (name: string) => ({ id: people.get(name)!, name, email: null })

/** Someone who has never said their name goes by their address. */
const NAMELESS = "nora"

const accountNameOf = (name: string) => (name === NAMELESS ? emailOf(name) : name)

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

/** Lets someone from outside into one project. */
async function addGuest(name: string, projectId: string): Promise<string> {
  const id = await addPerson(name)
  const invitation = { id: `invitation_${name}`, organizationId: contoso, teamIds: [] }
  await records.saveInvitation({
    ...invitation,
    email: emailOf(name),
    role: "viewer",
    projectId,
    invitedBy: "ada",
    expiresAt: new Date("2100-01-01")
  })
  await records.acceptInvitation(invitation, { id, name, email: emailOf(name) })

  return id
}

const objectsOf = (project: string, bucket: ReturnType<typeof memoryBucket>) =>
  projectObjects(r2Binding(bucket), { organization: contoso, project })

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

let bucket: ReturnType<typeof memoryBucket>

const saveRun = (change: Partial<RunRecord> = {}, project = shop) =>
  runsIn(objectsOf(project, bucket)).saveRun(toShopRun(change))

async function addProject(name: string, isOpenToEveryone: boolean): Promise<string> {
  const place = { host: "forge.example", repositoryId: name, repository: `git/${name}`, folder: "" }
  const id = (await records.addProject({ organizationId: contoso, name, ...place, isOpenToEveryone }))!
  await saveRun({}, id)
  await imagesIn(objectsOf(id, bucket)).write(IMAGE, PNG)

  return id
}

async function ask(name: string, path: string, method = "GET", body?: Sent, project = shop): Promise<Response> {
  const site = { forProject: () => ({ isolatesRuns: true, has: async () => false, letIn: async () => "" }) }
  const pages = await projects.findPages(project, site)
  const accounts = accountAt("forge.example", `@${name}`, name)

  return pages!.answer(
    new Request(`${ORIGIN}/api${path}`, body ? { method, body: JSON.stringify(body) } : { method }),
    {
      id: people.get(name)!,
      name: accountNameOf(name),
      email: emailOf(name),
      accounts
    }
  )
}

const list = async (name: string, runId = run.id, project = shop): Promise<readonly Conversation[]> =>
  (await ask(name, `/runs/${runId}/conversations`, "GET", undefined, project)).json()

/** Of the newest conversation. */
const listMessages = async (name: string) => (await list(name))[0]!.messages

const findFirst = async (name: string) => (await listMessages(name))[0]!.id

const message = (text: string, change: Partial<NewMessage> = {}): NewMessage => ({
  text,
  mentions: [],
  pictures: [],
  ...change
})

async function start(name: string, text: string, change: Partial<NewConversation> = {}): Promise<string> {
  const conversation = { place: null, isBlocking: false, message: message(text), ...change }
  const answer = await ask(name, `/runs/${run.id}/conversations`, "POST", conversation)
  expect(answer.status).toBe(200)

  return (await answer.json()).conversationId
}

const update = (name: string, id: string, change: ConversationChange, runId = run.id) =>
  ask(name, `/runs/${runId}/conversations/${id}`, "PATCH", change)

const reply = (name: string, id: string, text: string, runId = run.id) =>
  ask(name, `/runs/${runId}/conversations/${id}/messages`, "POST", message(text))

const change = (name: string, id: string, messageId: string, changed: MessageChange) =>
  ask(name, `/runs/${run.id}/conversations/${id}/messages/${messageId}`, "PATCH", changed)

const review = (name: string, submission: Partial<ReviewSubmission> = {}, runId = run.id) =>
  ask(name, `/runs/${runId}/review`, "POST", { verdicts: VERDICTS, acceptedIssues: {}, note: "", ...submission })

/** Lets nobody save anything before this many people want to. So none of them has seen what another one saves. */
function waitForWrites(count: number) {
  const batch = database.batch.bind(database)
  const { promise, resolve } = Promise.withResolvers<void>()
  let waiting = 0

  vi.spyOn(database, "batch").mockImplementation(async (statements) => {
    waiting += 1

    if (waiting === count) {
      resolve()
    }

    await promise

    return batch(statements)
  })
}

async function countRows(table: string): Promise<number> {
  const { results } = await database.prepare(`select * from ${table}`).all()

  return results.length
}

beforeEach(async () => {
  const roles = ["admin", "reviewer", "viewer"].map((slug) => ({ slug, name: slug }))
  emulator = await createEmulator({ port: 0, seed: { roles } })
  workos = connectWorkos({
    clientId: "client",
    apiKey: emulator.apiKey,
    server: { apiHostname: "localhost", port: Number(new URL(emulator.url).port), https: false }
  })
  database = await memoryDatabase()
  records = organizationRecords(database)
  saved = comments(database)
  people = new Map()
  bucket = memoryBucket()
  projects = hostedProjects({
    hideAddress: fingerprintWith("only-for-this-test"),
    objects: r2Binding(bucket),
    records,
    members: workosMembers(workos),
    hosts: new Map([[forge.address, forge]]),
    findDomain: async () => null,
    comments: saved,
    openPeople: projectPeople({ workos, records })
  })
  contoso = await createOrganization({ workos, records, name: "Contoso", founderId: await addPerson("ada") })
  await addPerson("bob", "reviewer")
  await addPerson("cleo", "viewer")
  shop = await addProject("shop", true)
  plans = await addProject("plans", false)
})

afterEach(async () => {
  vi.useRealTimers()
  await emulator.close()
})

describe("conversations", () => {
  it("shows a comment to everyone, and who hasn’t seen it yet", async () => {
    const mentions = [{ id: people.get("bob")!, name: "bob", memberCount: null }]
    const id = await start("cleo", "", { place: PLACE, message: message("Is this right, @bob?", { mentions }) })

    expect(await list("cleo")).toMatchObject([
      { id, place: PLACE, isUnread: false, isBlocking: false, resolved: null, verdict: null }
    ])

    const [seen] = await list("bob")

    expect(seen).toMatchObject({
      isUnread: true,
      messages: [
        {
          author: someone("cleo"),
          text: "Is this right, @bob?",
          mentions: [{ ...mentions[0], id: emailOf("bob") }],
          isNew: true
        }
      ]
    })

    expect((await update("bob", id, { isUnread: false })).status).toBe(200)
    expect(await list("bob")).toMatchObject([{ isUnread: false, messages: [{ isNew: false }] }])

    // It stays read, and only waits for them to come back.
    await update("bob", id, { isUnread: true })
    expect(await list("bob")).toMatchObject([{ isUnread: true, messages: [{ isNew: false }] }])
    expect(await list("ada")).toMatchObject([{ isUnread: true, messages: [{ isNew: true }] }])
  })

  it("saves answers and reactions, and says who they are from", async () => {
    const id = await start("ada", "Looks good.")
    await reply("cleo", id, "Really?")
    const messages = await listMessages("ada")
    const target = messages[1]!.id

    await change("ada", id, target, { reaction: { emoji: "👍", isOn: true } })
    await change("bob", id, target, { reaction: { emoji: "👍", isOn: true } })
    await change("bob", id, target, { reaction: { emoji: "👀", isOn: true } })
    await change("bob", id, target, { reaction: { emoji: "👀", isOn: false } })

    expect(await list("ada")).toMatchObject([
      {
        messages: [
          { author: me("ada"), text: "Looks good.", reactions: [] },
          {
            author: someone("cleo"),
            text: "Really?",
            isNew: true,
            reactions: [{ emoji: "👍", people: [me("ada"), someone("bob")] }]
          }
        ]
      }
    ])
    expect((await change("ada", id, target, { reaction: { emoji: "nice", isOn: true } })).status).toBe(422)
  })

  it("leaves resolving and blocking to reviewers, and lets everyone open a comment again", async () => {
    const id = await start("cleo", "Is this right?")
    const refused = await update("cleo", id, { isResolved: true })

    expect(refused.status).toBe(403)
    expect(await refused.json()).toMatchObject({ code: "viewer" })
    expect((await update("cleo", id, { isBlocking: true })).status).toBe(403)

    const blocking = { place: null, isBlocking: true, message: message("Wait!") }
    expect((await ask("cleo", `/runs/${run.id}/conversations`, "POST", blocking)).status).toBe(403)

    expect((await update("bob", id, { isResolved: true })).status).toBe(200)
    expect(await list("cleo")).toMatchObject([{ resolved: { by: someone("bob") } }])

    expect((await update("cleo", id, { isResolved: false })).status).toBe(200)
    expect(await list("cleo")).toMatchObject([{ resolved: null }])

    await update("bob", id, { isResolved: true })
    expect((await reply("cleo", id, "But why?")).status).toBe(200)
    expect(await list("cleo")).toMatchObject([{ resolved: null, messages: [{}, { text: "But why?" }] }])
  })

  it("only lets someone change and delete what they wrote themself", async () => {
    const id = await start("cleo", "Is this rihgt?")
    const first = await findFirst("cleo")

    expect((await change("ada", id, first, { text: "No." })).status).toBe(422)
    expect((await change("ada", id, first, { isDeleted: true })).status).toBe(422)
    expect((await change("cleo", id, first, { text: "" })).status).toBe(422)
    expect((await change("cleo", id, first, { text: "Is this right?" })).status).toBe(200)
    expect(await list("ada")).toMatchObject([{ messages: [{ text: "Is this right?", isEdited: true }] }])
  })

  it("brings a deleted comment back for ten minutes, and then forgets its words", async () => {
    vi.useFakeTimers({ now: new Date("2026-01-03"), toFake: ["Date"] })
    const id = await start("cleo", "A secret.")
    const first = await findFirst("cleo")

    await change("cleo", id, first, { isDeleted: true })
    expect(await list("ada")).toEqual([])

    await saved.cleanUp()
    expect((await change("cleo", id, first, { isDeleted: false })).status).toBe(200)
    expect(await list("ada")).toMatchObject([{ messages: [{ text: "A secret." }] }])

    vi.advanceTimersByTime(MINUTE)
    await reply("bob", id, "What?")
    await change("cleo", id, first, { isDeleted: true })
    expect(await list("ada")).toMatchObject([{ messages: [{ text: "", isDeleted: true }, { text: "What?" }] }])

    vi.advanceTimersByTime(10 * MINUTE)
    await saved.cleanUp()

    const { results } = await database.prepare("select body, body_text from comment").all()
    expect(JSON.stringify(results)).not.toContain("secret")
    expect((await change("cleo", id, first, { isDeleted: false })).status).toBe(422)
    expect(await list("ada")).toMatchObject([{ messages: [{ text: "", isDeleted: true }, { text: "What?" }] }])
  })

  it("never shows the comments of another project", async () => {
    const id = await start("ada", "Only for the shop.")

    expect(await list("ada", run.id, plans)).toEqual([])
    const path = `/runs/${run.id}/conversations/${id}/messages`
    expect((await ask("ada", path, "POST", message("Hello?"), plans)).status).toBe(422)
    expect((await ask("bob", path, "POST", message("Hello?"), plans)).status).toBe(404)
  })

  it("goes with its project, and keeps the name of someone who was removed", async () => {
    const id = await start("cleo", "I was here.")
    const messages = await listMessages("ada")
    await change("ada", id, messages[0]!.id, { reaction: { emoji: "👋", isOn: true } })
    await records.removePerson(contoso, { id: people.get("cleo")!, email: emailOf("cleo") })

    expect(await list("ada")).toMatchObject([{ messages: [{ author: someone("cleo") }] }])

    await records.deleteProject(shop)

    for (const table of ["comment_thread", "comment", "reaction", "conversation_reads"]) {
      expect(await countRows(table)).toBe(0)
    }
  })
})

describe("reviews", () => {
  it("holds an approval back until a blocking comment is resolved", async () => {
    const id = await start("bob", "Not yet.", { place: PLACE, isBlocking: true })
    const refused = await review("ada")

    expect(refused.status).toBe(422)
    expect(await refused.json()).toMatchObject({ message: "A comment blocks this approval. Resolve it first." })

    await update("ada", id, { isResolved: true })
    expect((await review("ada")).status).toBe(200)
  })

  it("doesn’t hold back a rejection", async () => {
    await start("bob", "Not yet.", { isBlocking: true })
    const verdicts = { "button--primary": { default: "rejected" } } as const

    expect((await review("ada", { verdicts, note: "Too large." })).status).toBe(200)
  })

  it("lets people answer the note of a review", async () => {
    await review("ada", { note: "Nice work." })
    expect(await list("bob")).toMatchObject([{ id: "review", verdict: "approved", isUnread: false }])

    expect((await change("bob", "review", "note", { reaction: { emoji: "🎉", isOn: true } })).status).toBe(200)
    expect((await reply("bob", "review", "Thanks!")).status).toBe(200)

    const [note, ...others] = await list("bob")

    expect(others).toEqual([])
    expect(note).toMatchObject({
      id: "review",
      verdict: "approved",
      messages: [
        { text: "Nice work.", author: { name: "ada" }, reactions: [{ emoji: "🎉", people: [me("bob")] }] },
        { text: "Thanks!", author: me("bob") }
      ]
    })
    expect((await change("ada", "review", note!.messages[0]!.id, { text: "Bad work." })).status).toBe(422)
  })

  it("keeps one conversation and loses nothing when several people answer a note at the same moment", async () => {
    await review("ada", { note: "Nice work." })
    const party = { reaction: { emoji: "🎉", isOn: true } }
    waitForWrites(5)

    const answers = await Promise.all([
      reply("bob", "review", "Thanks!"),
      reply("cleo", "review", "Agreed."),
      change("bob", "review", "note", party),
      change("cleo", "review", "note", party),
      update("ada", "review", { isResolved: true })
    ])

    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200])
    const [note, ...others] = await list("ada")
    expect(others).toEqual([])
    expect(note).toMatchObject({ id: "review", resolved: { by: me("ada") } })

    const [first, ...replies] = note!.messages
    expect(first).toMatchObject({ text: "Nice work.", reactions: [{ emoji: "🎉" }] })
    expect(first!.reactions[0]!.people.map(({ name }) => name).toSorted()).toEqual(["bob", "cleo"])
    expect(replies.map(({ text }) => text).toSorted()).toEqual(["Agreed.", "Thanks!"])
    expect(await countRows("comment")).toBe(3)

    // A later review has a note of its own.
    await review("ada", { note: "Still nice." })
    await reply("bob", "review", "Thanks again!")
    expect((await list("ada")).map(({ messages }) => messages[0]!.text).toSorted()).toEqual([
      "Nice work.",
      "Still nice."
    ])
  })

  it("keeps the note first, even when an answer is saved in the same moment", async () => {
    vi.useFakeTimers({ now: new Date("2026-01-01T12:00:00.000Z"), toFake: ["Date"] })
    await review("ada", { note: "Nice work." })
    const answers = ["One", "Two", "Three", "Four", "Five"]

    for (const answer of answers) {
      await reply("bob", "review", answer)
    }

    const [note, ...others] = (await listMessages("ada")).map(({ text }) => text)
    expect(note).toBe("Nice work.")
    expect(new Set(others)).toEqual(new Set(answers))
  })
})

describe("later runs", () => {
  const next = { id: NEXT_RUN, startedAt: "2026-01-02T00:00:00.000Z" }

  it("takes along what is still open, and what it is about", async () => {
    vi.useFakeTimers({ now: new Date("2026-01-01T12:00:00.000Z"), toFake: ["Date"] })
    const open = await start("bob", "Not yet.", { place: PLACE, isBlocking: true })
    vi.advanceTimersByTime(MINUTE)
    const done = await start("bob", "Fine.")
    await update("bob", done, { isResolved: true })
    await saveRun(next)

    expect(await list("ada", NEXT_RUN)).toMatchObject([{ id: open, place: PLACE, isPartMissing: false }])
    expect((await review("ada", {}, NEXT_RUN)).status).toBe(422)

    expect((await reply("ada", open, "And now?", NEXT_RUN)).status).toBe(200)
    expect(await list("bob")).toMatchObject([{ id: done }, { id: open, messages: [{}, { text: "And now?" }] }])
  })

  it("leaves the note of a review with its run", async () => {
    await review("ada", { note: "Nice work." })
    await reply("bob", "review", "Thanks!")
    await saveRun(next)

    expect(await list("ada", NEXT_RUN)).toEqual([])
  })

  it("shows the old picture when the new run doesn’t have the story any more", async () => {
    const id = await start("bob", "Not yet.", { place: PLACE })
    await saveRun({ ...next, results: [] })

    expect(await list("ada", NEXT_RUN)).toMatchObject([
      { id, place: null, isPartMissing: true, oldPicture: { url: `/projects/${shop}/api/pictures/${IMAGE}`, width: 1 } }
    ])
  })

  it("starts anew with another pull request, and on another branch", async () => {
    await start("bob", "Not yet.")
    await saveRun({ ...next, pullRequest: { number: 8, url: "https://forge.example/8", title: "New links" } })
    await saveRun({ ...next, id: "2026-01-03", branch: "another" })

    expect(await list("ada", NEXT_RUN)).toEqual([])
    expect(await list("ada", "2026-01-03")).toEqual([])
  })

  it("moves a pin, but only for its writer and for reviewers", async () => {
    const id = await start("ada", "Here.", { place: PLACE })
    const place = { ...PLACE, x: 0.25 }

    expect((await update("cleo", id, { place })).status).toBe(403)
    expect((await update("bob", id, { place })).status).toBe(200)
    expect(await list("ada")).toMatchObject([{ place }])
    expect((await update("bob", id, { place: { ...PLACE, changeId: "gone" } })).status).toBe(422)
  })

  it("moves a pin and changes whether it blocks at once, or does neither", async () => {
    const id = await start("ada", "Here.", { place: PLACE })
    const place = { ...PLACE, x: 0.25 }

    expect((await update("bob", id, { place, isBlocking: true })).status).toBe(200)
    expect(await list("ada")).toMatchObject([{ place, isBlocking: true }])
    expect((await update("bob", id, { place: PLACE, isBlocking: false })).status).toBe(200)
    expect(await list("ada")).toMatchObject([{ place: PLACE, isBlocking: false }])

    const gone = { ...PLACE, changeId: "gone" }
    expect((await update("bob", id, { place: gone, isBlocking: true, isResolved: true })).status).toBe(422)
    expect(await list("ada")).toMatchObject([{ place: PLACE, isBlocking: false, resolved: null }])
  })
})

describe("pictures in comments", () => {
  const toPicture = (type: string, bytes: Uint8Array): Picture => ({
    url: `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`,
    width: 1,
    height: 1,
    scale: 1,
    background: "#fff"
  })

  const send = (pictures: readonly Picture[]) =>
    ask("cleo", `/runs/${run.id}/conversations`, "POST", {
      place: null,
      isBlocking: false,
      message: message("", { pictures })
    })

  it("keeps them with the project’s files", async () => {
    // The page can say anything about a file, so only the file counts.
    expect((await send([toPicture("webp", PNG)])).status).toBe(200)
    const messages = await listMessages("ada")
    const { url } = messages[0]!.pictures[0]!
    expect(url).toBe(`/projects/${shop}/api/comment-pictures/${IMAGE}.png`)

    const path = url.slice(`/projects/${shop}/api`.length)
    const shown = await ask("bob", path)
    expect(shown.headers.get("content-type")).toBe("image/png")
    expect(Buffer.from(await shown.arrayBuffer()).equals(PNG)).toBe(true)

    expect((await ask("ada", path, "GET", undefined, plans)).status).toBe(404)
    expect((await ask("ada", "/comment-pictures/..%2Fruns")).status).toBe(404)
  })

  it("refuses files that could run code", async () => {
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)' />")

    expect((await send([toPicture("svg+xml", svg)])).status).toBe(422)
    expect(await list("ada")).toEqual([])
  })
})

describe("people", () => {
  const find = async (name: string, text: string, project = shop): Promise<PeopleSearch> =>
    (await ask(name, `/people?text=${text}`, "GET", undefined, project)).json()

  it("finds people and teams by the start of a name", async () => {
    const id = await records.addTeam({
      organizationId: contoso,
      name: "Buttons",
      people: [people.get("bob")!],
      projects: [plans]
    })

    expect(await find("ada", "B", plans)).toMatchObject({
      people: [{ id: people.get("bob"), name: "bob", email: emailOf("bob"), canOpenProject: true }],
      groups: [{ id, name: "Buttons", memberCount: 1 }],
      count: 1
    })
    expect(await find("ada", "", plans)).toMatchObject({
      people: [
        { ...me("ada"), canOpenProject: true },
        { canOpenProject: true },
        { name: "cleo", canOpenProject: false }
      ]
    })
    // The team’s name could tell about the other project.
    expect(await find("cleo", "b")).toMatchObject({ people: [{ name: "bob" }], groups: [] })
    expect(await find("cleo", "BOB@contoso.example")).toMatchObject({ people: [{ name: "bob" }], count: 1 })
    expect(await find("cleo", "contoso.example")).toMatchObject({ people: [], count: 0 })

    expect(await (await ask("bob", `/groups/${id}`, "GET", undefined, plans)).json()).toMatchObject({
      name: "Buttons",
      members: [me("bob")]
    })
    expect((await ask("cleo", `/groups/${id}`)).status).toBe(404)
  })

  it("shows a guest who can open the project, and nobody’s address", async () => {
    const gil = await addGuest("gil", plans)

    expect(await find("gil", "", plans)).toMatchObject({
      people: [
        { name: "ada", email: null },
        { ...me("gil"), canOpenProject: true }
      ],
      count: 2
    })
    expect(await find("gil", emailOf("gil"), plans)).toMatchObject({ people: [me("gil")], count: 1 })
    // Someone else’s address finds as little as one that nobody has.
    expect(await find("gil", emailOf("ada"), plans)).toEqual(await find("gil", emailOf("nobody"), plans))
    expect(await find("ada", "gil", plans)).toMatchObject({ people: [{ id: gil, email: emailOf("gil") }] })
    expect(await find("ada", "gil")).toMatchObject({ people: [] })
    expect(await (await ask("gil", `/people/${people.get("ada")}`, "GET", undefined, plans)).json()).toMatchObject({
      name: "ada",
      email: null
    })
    expect((await ask("gil", `/people/${people.get("bob")}`, "GET", undefined, plans)).status).toBe(404)
  })

  it("never tells a guest an address, not even of someone who goes by theirs", async () => {
    await addGuest("gil", shop)
    const id = await addPerson(NAMELESS, "reviewer")
    const [nora] = (await find("ada", emailOf(NAMELESS))).people
    expect(nora).toMatchObject({ id, name: NAMELESS, email: emailOf(NAMELESS) })

    /** Everything that a guest gets about the comments and the people of the project. */
    async function readAsGuest() {
      const paths = [`/runs/${run.id}/conversations`, "/people?text=", `/people?text=${NAMELESS}`, `/people/${id}`]
      const answers = await Promise.all(paths.map(async (path) => (await ask("gil", path)).text()))

      return answers.join("\n").replaceAll(emailOf("gil"), "their own")
    }

    const mentions = [{ id, name: nora!.name, memberCount: null }]
    const thread = await start("bob", "", { message: message(`What do you think, @${nora!.name}?`, { mentions }) })
    await reply(NAMELESS, thread, "Fine.")
    await change("bob", thread, await findFirst("bob"), { reaction: { emoji: "👍", isOn: true } })
    await change(NAMELESS, thread, await findFirst("bob"), { reaction: { emoji: "👍", isOn: true } })
    await update(NAMELESS, thread, { isResolved: true })
    expect((await review(NAMELESS, { note: "Nice work." })).status).toBe(200)

    const author = { name: NAMELESS, email: null }
    const note = { id: "review", messages: [{ author, text: "Nice work." }] }
    expect(await list("gil")).toMatchObject([
      note,
      {
        messages: [{ reactions: [{ people: [someone("bob"), { id, ...author }] }] }, { author: { id, ...author } }],
        resolved: { by: { id, ...author } }
      }
    ])
    expect(await readAsGuest()).not.toMatch(ADDRESS)

    // An answer saves the note, which then outlives the review.
    await reply("bob", "review", "Thanks!")
    expect(await list("gil")).toMatchObject([
      { id: "review", messages: [{ author, text: "Nice work." }, { text: "Thanks!" }] },
      {}
    ])
    expect(await readAsGuest()).not.toMatch(ADDRESS)

    expect((await ask(NAMELESS, `/runs/${run.id}/review`, "DELETE")).status).toBe(200)
    expect(await list("gil")).toMatchObject([{ messages: [{ author, text: "Nice work." }, {}] }, {}])
    expect(await readAsGuest()).not.toMatch(ADDRESS)
  })
})
