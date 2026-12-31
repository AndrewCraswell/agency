import type { Mention, NoticePage } from "@better-apps/refracto/review/model"
import type { NewMessage } from "@better-apps/refracto/review/source"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { openContoso, type Contoso } from "./fixtures/contoso.ts"
import { run } from "./fixtures/shopRun.ts"

const PLACE = { changeId: "button--primary", shotId: "default", x: 0.5, y: 0.5, area: null, part: null }

let opened: Contoso

const idOf = (name: string) => opened.people.get(name)!
const mention = (name: string): Mention => ({ id: idOf(name), name, memberCount: null })

const message = (text: string, ...mentions: readonly Mention[]): NewMessage => ({
  text,
  mentions: [...mentions],
  pictures: []
})

async function send<Body>(name: string, path: string, method: string, body: Body, project = opened.shop) {
  const answer = await opened.ask(name, `/runs/${run.id}${path}`, method, JSON.stringify(body), project)
  expect(answer.status).toBe(200)

  return answer
}

async function start(name: string, said: NewMessage, project = opened.shop): Promise<string> {
  const answer = await send(name, "/conversations", "POST", { place: PLACE, isBlocking: false, message: said }, project)

  return (await answer.json()).conversationId
}

const reply = (name: string, id: string, said: NewMessage) => send(name, `/conversations/${id}/messages`, "POST", said)

const load = async (name: string, after = ""): Promise<NoticePage> =>
  (await opened.askNotices(name, after && `?after=${after}`)).json()

/** Such as "mention by ada: Look at this". */
const read = async (name: string) =>
  (await load(name)).notices.map(({ kind, by, text }) => `${kind} by ${by.name}: ${text}`)

const count = async (name: string): Promise<number> => (await (await opened.askNotices(name, "/unread")).json()).count

const markRead = (name: string, id: string | null) => opened.askNotices(name, "/read", JSON.stringify({ id }))

beforeEach(async () => {
  opened = await openContoso()
})

afterEach(async () => {
  await opened.close()
})

describe("what someone hears about", () => {
  it("is a mention, with the words and the way to them", async () => {
    const id = await start("ada", message("Is this right?", mention("bob"), mention("ada")))

    expect((await load("bob")).notices).toEqual([
      {
        id: "message-1",
        kind: "mention",
        by: { id: idOf("ada"), name: "ada", email: null },
        createdAt: "1970-01-01T00:01:00.000Z",
        isUnread: true,
        project: { id: opened.shop, name: "shop", isOpen: true },
        run: { id: run.id, title: "New buttons" },
        conversation: { id, place: PLACE },
        about: expect.stringMatching(/^\S.* \S/),
        text: "Is this right?"
      }
    ])
    expect(await read("ada")).toEqual([])
    expect(await read("cleo")).toEqual([])
  })

  it("is a mention of their team", async () => {
    const teamId = await opened.records.addTeam({
      organizationId: opened.contoso,
      name: "Design",
      hasAllProjects: true,
      people: [idOf("bob"), idOf("cleo")]
    })

    await start("bob", message("Which red?", { id: teamId!, name: "Design", memberCount: 2 }))

    expect(await read("cleo")).toEqual(["mention by bob: Which red?"])
    expect(await read("bob")).toEqual([])
  })

  it("is an answer, but only once for each message", async () => {
    const id = await start("ada", message("Is this right?"))
    await reply("bob", id, message("Yes."))
    expect(await read("ada")).toEqual(["reply by bob: Yes."])

    await reply("cleo", id, message("No.", mention("bob")))

    expect(await read("ada")).toEqual(["reply by cleo: No.", "reply by bob: Yes."])
    expect(await read("bob")).toEqual(["mention by cleo: No."])
  })

  it("is a name that someone adds later", async () => {
    const id = await start("ada", message("Is this right?", mention("bob")))
    const answer = await opened.ask("ada", `/runs/${run.id}/conversations`, "GET", undefined, opened.shop)
    const [conversation] = await answer.json()
    const changed = { text: "Is this right now?", mentions: [mention("bob"), mention("cleo")] }
    await send("ada", `/conversations/${id}/messages/${conversation.messages[0].id}`, "PATCH", changed)

    expect(await read("bob")).toEqual(["mention by ada: Is this right now?"])
    expect(await read("cleo")).toEqual(["mention by ada: Is this right now?"])
  })

  it("is a comment of theirs that someone else resolves", async () => {
    const id = await start("cleo", message("This is too dark."))
    await send("bob", `/conversations/${id}`, "PATCH", { isResolved: true })
    await send("bob", `/conversations/${id}`, "PATCH", { isResolved: true })

    expect(await read("cleo")).toEqual(["resolved by bob: This is too dark."])
    expect(await read("bob")).toEqual([])
  })

  it("is a request to review, but not a second one", async () => {
    const asked = { personIds: [idOf("bob"), idOf("ada")], isOptional: false }
    await send("ada", "/reviewers", "PUT", asked)
    await send("ada", "/reviewers", "PUT", { ...asked, isOptional: true })

    expect((await load("bob")).notices).toMatchObject([
      { kind: "review", conversation: null, about: "1 story", text: "New buttons" }
    ])
    expect(await read("ada")).toEqual([])
  })

  it("is nothing from a project that they can’t open", async () => {
    await start("ada", message("A secret.", mention("bob")), opened.plans)

    expect(await read("bob")).toEqual([])
    expect(await count("bob")).toBe(0)
  })
})

describe("the list", () => {
  it("shows the older ones on the next page", async () => {
    await start("ada", message("One.", mention("bob")))
    await opened.askNotices("bob")
    await start("ada", message("Two.", mention("bob")))
    await opened.askNotices("bob")
    await start("ada", message("Three.", mention("bob")))

    const { notices, next } = await load("bob")
    expect(notices.map(({ text }) => text)).toEqual(["Three.", "Two."])

    const older = await load("bob", next!)
    expect(older).toMatchObject({ notices: [{ text: "One." }], next: null })
  })

  it("forgets the words of a deleted comment", async () => {
    const id = await start("ada", message("Oh no.", mention("bob")))
    const answer = await opened.ask("ada", `/runs/${run.id}/conversations`, "GET", undefined, opened.shop)
    const [conversation] = await answer.json()
    await send("ada", `/conversations/${id}/messages/${conversation.messages[0].id}`, "PATCH", { isDeleted: true })

    expect((await load("bob")).notices).toMatchObject([{ kind: "mention", text: null }])
  })

  it("leaves out a project that someone has lost", async () => {
    await start("ada", message("Is this right?", mention("bob")))
    expect(await read("bob")).toHaveLength(1)
    expect(await count("bob")).toBe(1)

    await opened.removeFromOrganization("bob")
    expect(await read("bob")).toEqual([])
    expect(await count("bob")).toBe(0)
  })

  it("reads on when everything on a page is from a project that someone has lost", async () => {
    await start("ada", message("Is this right?", mention("bob")))
    await opened.askNotices("bob")

    const lost = {
      kind: "mention",
      by: { id: idOf("ada"), name: "ada" },
      projectId: "lost",
      about: "",
      commentId: null
    } as const

    const send = () => opened.messenger.send([idOf("bob")], { ...lost, run: { id: "1", title: "" } })

    // Two on each page.
    for (let sent = 0; sent < 5; sent += 1) {
      await send()
    }

    expect(await load("bob")).toMatchObject({ notices: [{ text: "Is this right?" }], next: null })
    expect(await count("bob")).toBe(1)

    // It doesn't search forever. The rest is one click away.
    for (let sent = 0; sent < 10; sent += 1) {
      await send()
    }

    const { notices, next } = await load("bob")
    expect(notices).toEqual([])
    expect((await load("bob", next!)).notices).toMatchObject([{ text: "Is this right?" }])
  })

  it("counts what is new, until someone has read it", async () => {
    await start("ada", message("One.", mention("bob")))
    await start("ada", message("Two.", mention("bob")))
    expect(await count("bob")).toBe(2)

    expect((await markRead("bob", "message-1")).status).toBe(200)
    expect(await count("bob")).toBe(1)

    await markRead("bob", null)
    expect(await count("bob")).toBe(0)
    expect((await load("bob")).notices.every(({ isUnread }) => !isUnread)).toBe(true)
  })

  it("asks once for the count when the first page has everything", async () => {
    const listUnread = vi.spyOn(opened.messenger, "listUnread")
    await start("ada", message("One.", mention("bob")))
    expect(await count("bob")).toBe(1)
    expect(listUnread).toHaveBeenCalledTimes(1)

    await start("ada", message("Two.", mention("bob")))
    await start("ada", message("Three.", mention("bob")))
    expect(await count("bob")).toBe(3)
  })

  it("refuses to mark nothing in particular", async () => {
    expect((await opened.askNotices("bob", "/read", "{}")).status).toBe(400)
  })
})

describe("when the messenger isn’t answering", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockReturnValue()
  })

  it("still saves a comment", async () => {
    vi.spyOn(opened.messenger, "send").mockRejectedValue(new Error("No answer."))
    await start("ada", message("Is this right?", mention("bob")))

    expect(await read("bob")).toEqual([])
    expect(console.error).toHaveBeenCalledWith("Nobody heard about something that happened.", new Error("No answer."))
  })

  it("says so", async () => {
    vi.spyOn(opened.messenger, "list").mockRejectedValue(new Error("No answer."))

    expect((await opened.askNotices("bob")).status).toBe(503)
  })
})
