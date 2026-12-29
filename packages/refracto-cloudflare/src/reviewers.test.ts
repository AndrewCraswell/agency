import type { Person, ReviewSubmission, RunDetails } from "@better-apps/refracto/review/model"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { createOrganization } from "./createOrganization.ts"
import { emailOf, me, openContoso, type Contoso } from "./fixtures/contoso.ts"
import { run } from "./fixtures/shopRun.ts"

const NEXT_RUN = "2026-01-02"
const APPROVED: ReviewSubmission["verdicts"] = { "button--primary": { default: "approved" } }
const REJECTED: ReviewSubmission["verdicts"] = { "button--primary": { default: "rejected" } }

let opened: Contoso

const idOf = (name: string) => opened.people.get(name)!

async function ask(name: string, path: string, method = "GET", body?: string, project = opened.shop) {
  return opened.ask(name, path, method, body, project)
}

const open = async (name: string, runId = run.id): Promise<RunDetails> => (await ask(name, `/runs/${runId}`)).json()

const invite = (name: string, asked: string, isOptional: boolean, runId = run.id) =>
  ask(name, `/runs/${runId}/reviewers`, "PUT", JSON.stringify({ personIds: [idOf(asked)], isOptional }))

const remove = (name: string, ...asked: readonly string[]) =>
  ask(name, `/runs/${run.id}/reviewers`, "DELETE", JSON.stringify({ personIds: asked.map(idOf) }))

const review = (name: string, verdicts = APPROVED, note = "") =>
  ask(name, `/runs/${run.id}/review`, "POST", JSON.stringify({ verdicts, acceptedIssues: {}, note }))

const takeBack = (name: string) => ask(name, `/runs/${run.id}/review`, "DELETE", "{}")

/** Bob holds the run up with a comment. Returns how Ada resolves it. */
async function block() {
  const comment = { place: null, isBlocking: true, message: { text: "Not yet.", mentions: [], pictures: [] } }
  const started = await ask("bob", `/runs/${run.id}/conversations`, "POST", JSON.stringify(comment))
  const { conversationId } = await started.json()

  return () =>
    ask("ada", `/runs/${run.id}/conversations/${conversationId}`, "PATCH", JSON.stringify({ isResolved: true }))
}

async function expectBlocked(answer: Response) {
  expect(answer.status).toBe(422)
  expect(await answer.json()).toMatchObject({ message: "A comment blocks this approval. Resolve it first." })
}

/** Who reviews the run, and what they said, as Ada sees it. */
const readStates = async (runId?: string) =>
  Object.fromEntries(
    (await open("ada", runId)).reviewers.map(({ person, state, isOptional }) => [
      person.name,
      isOptional ? `${state}, optional` : state
    ])
  )

beforeEach(async () => {
  opened = await openContoso()
})

afterEach(async () => {
  await opened.close()
})

describe("the reviewers of a run", () => {
  it("are whoever looks at it, until someone asks others", async () => {
    expect((await open("ada")).reviewers).toMatchObject([{ person: me("ada"), state: "waiting", isOptional: false }])

    expect((await invite("ada", "bob", true)).status).toBe(200)
    expect(await readStates()).toEqual({ bob: "waiting, optional", ada: "waiting" })

    await invite("ada", "bob", false)
    expect(await readStates()).toEqual({ bob: "waiting" })

    expect((await open("ada")).reviewers).toMatchObject([
      { person: { id: idOf("bob"), name: "bob", email: null }, reason: "Asked by you" }
    ])
    expect((await open("bob")).reviewers).toMatchObject([{ person: me("bob"), reason: "Asked by ada" }])
  })

  it("stay with the pull request after another push", async () => {
    await invite("ada", "bob", false)
    await opened.saveRun({ id: NEXT_RUN, startedAt: "2026-01-02T00:00:00.000Z" }, opened.shop)
    expect(await readStates(NEXT_RUN)).toEqual({ bob: "waiting" })

    const other = { number: 8, url: "https://forge.example/8", title: "New links" }
    await opened.saveRun({ id: "2026-01-03", branch: "other", pullRequest: other }, opened.shop)
    expect(await readStates("2026-01-03")).toEqual({ ada: "waiting" })

    // The older run has a newer one, so nobody has to review it.
    expect((await invite("ada", "ada", false)).status).toBe(409)
  })

  it("are in the list of runs", async () => {
    await invite("ada", "bob", false)
    const [listed] = await (await ask("ada", "/runs")).json()
    expect(listed).toMatchObject({ outcome: "review", reviewers: [{ person: { name: "bob" }, state: "waiting" }] })
  })

  it("can only be people who can review the project", async () => {
    const viewer = await invite("ada", "cleo", true)
    expect(viewer.status).toBe(422)
    expect((await viewer.json()).message).toBe("cleo can only look at this project, so they can’t review its runs.")

    await opened.addPerson("dan")
    expect((await invite("ada", "dan", true)).status).toBe(422)

    await opened.addGuest("gwen", opened.shop, "reviewer")
    await opened.addGuest("hugo", opened.plans, "reviewer")
    expect((await invite("ada", "gwen", true)).status).toBe(200)
    expect((await invite("ada", "hugo", true)).status).toBe(422)
  })

  it("are chosen by reviewers only", async () => {
    const refused = await invite("cleo", "bob", true)
    expect(refused.status).toBe(403)

    expect((await refused.json()).message).toBe(
      "You can look at this project, but only a reviewer can choose who reviews a run."
    )
    expect((await invite("bob", "ada", true)).status).toBe(200)
  })

  it("never tell a guest an address", async () => {
    await opened.addGuest("gwen", opened.shop, "reviewer")
    await invite("ada", "bob", false)
    await review("ada")
    const answer = await ask("gwen", `/runs/${run.id}`)
    const text = await answer.text()

    expect(text).toContain("Asked by ada")
    expect(text).not.toContain(emailOf("ada"))
    expect(text).not.toContain(emailOf("bob"))

    const { reviewers }: { reviewers: readonly { person: Person }[] } = JSON.parse(text)
    expect(reviewers.map(({ person }) => person.id)).toEqual([idOf("bob"), idOf("ada")])
  })

  it("no longer have someone whom the organization removed", async () => {
    await invite("ada", "bob", false)
    await opened.records.removePerson(opened.contoso, { id: idOf("bob"), email: emailOf("bob") })
    expect(await readStates()).toEqual({ ada: "waiting" })
  })

  it("stay when another organization removes them or whoever asked them", async () => {
    const { workos, records } = opened
    const fabrikam = await createOrganization({ workos, records, name: "Fabrikam", founderId: idOf("ada") })
    await invite("ada", "bob", false)

    for (const name of ["ada", "bob"]) {
      await records.removePerson(fabrikam, { id: idOf(name), email: emailOf(name) })
    }

    expect((await open("ada")).reviewers).toMatchObject([
      { person: { id: idOf("bob"), name: "bob" }, state: "waiting", isOptional: false, reason: "Asked by you" }
    ])
  })

  it("still hold a run up when nobody knows their name", async () => {
    await invite("ada", "bob", false)
    await opened.database.prepare("delete from people where id = ?").bind(idOf("bob")).run()
    expect(await readStates()).toEqual({ Someone: "waiting" })

    await review("ada")
    expect(await open("ada")).toMatchObject({ outcome: "review" })
    expect(opened.countCommits()).toBe(0)
  })

  it("change together, or not at all", async () => {
    const askAll = (names: readonly string[], isOptional: boolean) =>
      ask("ada", `/runs/${run.id}/reviewers`, "PUT", JSON.stringify({ personIds: names.map(idOf), isOptional }))

    await opened.addGuest("gwen", opened.shop, "reviewer")
    expect((await askAll(["bob", "cleo"], false)).status).toBe(422)
    expect(await readStates()).toEqual({ ada: "waiting" })

    expect((await askAll(["bob", "gwen"], false)).status).toBe(200)
    await review("ada")
    expect((await remove("ada", "bob", "ada")).status).toBe(422)
    expect(await readStates()).toEqual({ bob: "waiting", gwen: "waiting", ada: "approved" })

    // The run waits for nobody after this, and it is still one change.
    expect((await remove("ada", "bob", "gwen")).status).toBe(200)
    expect(await readStates()).toEqual({ ada: "approved" })
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
    expect(opened.countCommits()).toBe(1)
  })
})

describe("a run that waits for several people", () => {
  it("is only approved once each of them approved it", async () => {
    await invite("ada", "bob", false)
    expect((await review("ada", APPROVED, "Nice.")).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "review", canChangeReview: true })
    expect(await readStates()).toEqual({ bob: "waiting", ada: "approved" })
    expect(opened.countCommits()).toBe(0)

    await review("bob", APPROVED, "Yes.")
    expect(await open("ada")).toMatchObject({ outcome: "approved", canChangeReview: false })
    expect(opened.countCommits()).toBe(1)

    const notes = await (await ask("ada", `/runs/${run.id}/conversations`)).json()
    expect(notes).toMatchObject([
      { verdict: "approved", messages: [{ text: "Yes.", author: { name: "bob" } }] },
      { verdict: "approved", messages: [{ text: "Nice.", author: { name: "ada" } }] }
    ])
  })

  it("lets everyone decide for themself", async () => {
    const readVerdict = async (name: string) => (await open(name)).changes[0]!.shots[0]!.verdict
    const readRecord = async (name: string) => (await ask(name, `/runs/${run.id}/record`)).json()

    await invite("ada", "bob", false)
    await review("ada")
    expect(await readVerdict("ada")).toBe("approved")
    expect(await readVerdict("bob")).toBeNull()
    expect((await readRecord("bob")).run.results[0].decisions.image).toBeNull()
    expect((await readRecord("ada")).run.results[0].decisions.image).toBe("accepted")
    expect((await readRecord("bob")).reviewers).toHaveLength(2)

    await review("bob")
    expect(await readVerdict("bob")).toBe("approved")
  })

  it("lets someone change a rejection after someone else has answered", async () => {
    await invite("ada", "bob", false)
    await invite("ada", "ada", false)
    await review("ada", REJECTED, "The colour is wrong.")
    await review("bob")
    expect(await open("ada")).toMatchObject({ outcome: "rejected", canChangeReview: true })

    expect((await takeBack("ada")).status).toBe(200)
    expect(await readStates()).toEqual({ bob: "approved", ada: "waiting" })
    expect(await open("ada")).toMatchObject({ outcome: "review" })

    await review("ada")
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
    expect(opened.countCommits()).toBe(1)
  })

  it("lets people take their answer back, and says who else answered", async () => {
    await invite("ada", "bob", false)
    await review("ada")
    await takeBack("ada")
    expect(await readStates()).toEqual({ bob: "waiting" })

    await review("bob", REJECTED, "The colour is wrong.")
    expect(await open("ada")).toMatchObject({ outcome: "rejected" })
    expect(await readStates()).toEqual({ bob: "rejected" })
  })

  it("is approved when the last one who had to answer doesn’t have to anymore", async () => {
    await invite("ada", "bob", false)
    await review("ada")
    expect((await invite("ada", "bob", true)).status).toBe(200)

    expect(await open("ada")).toMatchObject({ outcome: "approved" })
    expect(await readStates()).toEqual({ bob: "waiting, optional", ada: "approved" })
    expect(opened.countCommits()).toBe(1)
    expect((await remove("ada", "bob")).status).toBe(422)
  })

  it("keeps whoever has answered in its list", async () => {
    await invite("ada", "bob", false)
    await invite("ada", "ada", false)
    await review("ada")
    expect((await remove("bob", "ada")).status).toBe(422)
    expect((await remove("ada", "bob")).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
  })
})

describe("a run whose last awaited reviewer leaves the organization", () => {
  beforeEach(async () => {
    await invite("ada", "bob", false)
    await review("ada")
  })

  it("is approved when the admin may approve it", async () => {
    expect((await opened.removeFromOrganization("bob")).status).toBe(200)

    expect(await open("ada")).toMatchObject({ outcome: "approved" })
    expect(await readStates()).toEqual({ ada: "approved" })
    expect(opened.countCommits()).toBe(1)
  })

  it("is approved however many newer runs there are elsewhere", async () => {
    const newer = Array.from({ length: 31 }, (_, index) => String(index + 1).padStart(2, "0"))

    await Promise.all(
      newer.map((name) =>
        opened.saveRun({ id: `2026-02-${name}`, branch: `other-${name}`, pullRequest: undefined }, opened.shop)
      )
    )

    // A flaky mark is a commit, so it starts another run of the same pull request.
    await opened.saveRun({ id: "2026-03-01", commit: "def" }, opened.shop)
    const saved = await opened.loadRun(run.id, opened.shop)
    await opened.saveRun({ ...saved, decisionCommits: ["def"] }, opened.shop)

    expect((await opened.removeFromOrganization("bob")).status).toBe(200)
    expect(await opened.loadRun(run.id, opened.shop)).toMatchObject({ review: { reviewer: { name: "ada" } } })
    expect(opened.countCommits()).toBe(1)
  })

  it("still waits when it waits for someone else, too", async () => {
    await opened.addGuest("gwen", opened.shop, "reviewer")
    await invite("ada", "gwen", false)
    expect((await opened.removeFromOrganization("bob")).status).toBe(200)

    expect(await readStates()).toEqual({ gwen: "waiting", ada: "approved" })
    expect(opened.countCommits()).toBe(0)

    expect((await opened.removeFromOrganization("gwen")).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
  })

  it("can be finished by anyone who may approve when the admin may not", async () => {
    await opened.addGuest("gwen", opened.shop, "reviewer")
    expect((await opened.removeFromOrganization("bob", { hasAccount: false })).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "review", canChangeReview: true })
    expect(opened.countCommits()).toBe(0)

    expect((await review("gwen")).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
    expect(opened.countCommits()).toBe(1)
  })

  it("doesn't keep anyone in the organization when the approval can't be saved", async () => {
    const report = vi.spyOn(console, "error").mockReturnValue()
    opened.setForgeDown(true)
    expect((await opened.removeFromOrganization("bob")).status).toBe(200)
    expect(report).toHaveBeenCalledOnce()
    report.mockRestore()
    expect(await readStates()).toEqual({ ada: "approved" })
    expect(await open("ada")).toMatchObject({ outcome: "review" })

    // Whoever approved it last can also change their own answer.
    opened.setForgeDown(false)
    await takeBack("ada")
    await review("ada")
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
    expect(opened.countCommits()).toBe(1)
  })

  it("can also be finished by asking someone who doesn't have to answer", async () => {
    await opened.addGuest("gwen", opened.shop, "reviewer")
    await opened.removeFromOrganization("bob", { hasAccount: false })
    expect((await invite("ada", "gwen", true)).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
  })
})

describe("a run that a comment blocks", () => {
  it("isn’t approved by a change to its reviewers", async () => {
    await opened.addGuest("gwen", opened.shop, "reviewer")
    await invite("ada", "bob", false)
    await review("ada")
    const resolve = await block()

    await expectBlocked(await invite("ada", "bob", true))
    await expectBlocked(await remove("ada", "bob"))
    expect(await readStates()).toEqual({ bob: "waiting", ada: "approved" })
    expect(await open("ada")).toMatchObject({ outcome: "review" })
    expect(opened.countCommits()).toBe(0)

    // The run still waits for Bob, so this approves nothing.
    expect((await invite("ada", "gwen", true)).status).toBe(200)

    await resolve()
    expect((await remove("ada", "bob")).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
  })

  it("still waits after the last awaited reviewer leaves the organization", async () => {
    await invite("ada", "bob", false)
    await review("ada")
    const resolve = await block()
    const report = vi.spyOn(console, "error").mockReturnValue()

    expect((await opened.removeFromOrganization("bob")).status).toBe(200)
    expect(report).toHaveBeenCalledOnce()
    report.mockRestore()
    expect(await readStates()).toEqual({ ada: "approved" })
    expect(await open("ada")).toMatchObject({ outcome: "review" })
    expect(opened.countCommits()).toBe(0)

    // Then anyone who may approve can finish it.
    await resolve()
    await opened.addGuest("gwen", opened.shop, "reviewer")
    expect((await review("gwen")).status).toBe(200)
    expect(await open("ada")).toMatchObject({ outcome: "approved" })
  })
})
