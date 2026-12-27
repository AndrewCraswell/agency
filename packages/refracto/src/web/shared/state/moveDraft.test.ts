import { expect, it } from "vite-plus/test"
import type { Change, RunDetails, Shot } from "../../../review/model.ts"
import { reviewRun, sampleChange, wideRun } from "../../testing/samples.ts"
import { EMPTY_DRAFT, type Draft } from "./drafts.ts"
import { moveDraft } from "./moveDraft.ts"

const plain = sampleChange("button--primary")
const failed = sampleChange("dialog--default")
const withIssues = sampleChange("button--form")

function createRun(...changes: readonly Change[]): RunDetails {
  return { ...reviewRun, changes }
}

/** Changes one mode of a story. */
function edit(change: Change, shotId: string, shot: Partial<Shot>): Change {
  return { ...change, shots: change.shots.map((other) => (other.id === shotId ? { ...other, ...shot } : other)) }
}

function decide({ id, shots }: Change, verdict: "approved" | "rejected" = "approved"): Draft {
  return { ...EMPTY_DRAFT, verdicts: { [id]: Object.fromEntries(shots.map((shot) => [shot.id, verdict])) } }
}

const move = (draft: Draft, from: Change, to: Change, own = EMPTY_DRAFT) =>
  moveDraft(draft, createRun(from), createRun(to), own)

it("brings along the decisions about pictures that are the same", () => {
  const moved = move(decide(plain), plain, plain)

  expect(moved.verdicts).toEqual(decide(plain).verdicts)
  expect(moved.counts).toMatchObject({ approved: plain.shots.length, open: 0 })
})

it.each(["before", "after"] as const)("asks again when the picture %s the change is another one", (side) => {
  const [first] = plain.shots
  const picture = { ...first![side]!, url: "/pictures/other.png" }
  const moved = move(decide(plain, "rejected"), plain, edit(plain, first!.id, { [side]: picture }))

  expect(moved.verdicts[plain.id]).not.toHaveProperty(first!.id)
  expect(moved.counts).toMatchObject({ rejected: plain.shots.length - 1, open: 1 })
})

it("asks again when a picture is gone in both runs, because it can have been another one", () => {
  const [first] = plain.shots
  const withoutNew = edit(plain, first!.id, { after: null })
  const withoutApproved = edit(plain, first!.id, { before: null, isBeforeMissing: true })

  expect(move(decide(plain), withoutNew, withoutNew).verdicts[plain.id]).not.toHaveProperty(first!.id)
  expect(move(decide(plain), withoutApproved, withoutApproved).verdicts[plain.id]).not.toHaveProperty(first!.id)
})

it("brings along the decisions about new and removed stories, which only have one picture", () => {
  const [first] = plain.shots
  const added = edit(plain, first!.id, { before: null, isNew: true })
  const removed = edit(plain, first!.id, { after: null, isRemoved: true })

  expect(move(decide(plain), added, added).verdicts).toEqual(decide(plain).verdicts)
  expect(move(decide(plain), removed, removed).verdicts).toEqual(decide(plain).verdicts)
})

it("asks again about a story that failed, about one that isn’t there, and about a change that many screenshots share", () => {
  const shared = wideRun.changes.find(({ size }) => size !== null)!

  expect(move(decide(failed, "rejected"), failed, failed).verdicts).toEqual({})
  expect(move(decide(plain), plain, withIssues).verdicts).toEqual({})
  expect(move(decide(shared), shared, shared).verdicts).toEqual({})
})

it("brings along why an issue is ignored, unless a mode that has it looks different", () => {
  const reasons = Object.fromEntries(withIssues.issues.map(({ id }) => [id, "Fix is planned"]))
  const draft: Draft = { ...EMPTY_DRAFT, acceptedIssues: { [withIssues.id]: reasons } }
  const [issue] = withIssues.issues
  const shot = withIssues.shots.find(({ id }) => issue!.states[id] === "new")!
  const different = edit(withIssues, shot.id, { after: { ...shot.after!, url: "/pictures/other.png" } })

  expect(move(draft, withIssues, withIssues).acceptedIssues).toEqual({ [withIssues.id]: reasons })
  expect(move(draft, withIssues, different).acceptedIssues[withIssues.id] ?? {}).not.toHaveProperty(issue!.id)
})

it("asks again when a picture is the same but has another new issue", () => {
  const [issue] = withIssues.issues
  const more = { ...withIssues, issues: [...withIssues.issues, { ...issue!, id: "another" }] }

  expect(move(decide(withIssues), withIssues, more).verdicts[withIssues.id] ?? {}).not.toHaveProperty(
    withIssues.shots.find(({ id }) => issue!.states[id] === "new")!.id
  )
})

it.each([
  { name: "is about another element", change: { element: "#another" } },
  { name: "can’t be ignored anymore", change: { canAccept: false } }
])("asks again when a picture is the same but its issue $name", ({ change }) => {
  const reasons = Object.fromEntries(withIssues.issues.map(({ id }) => [id, "Fix is planned"]))
  const draft = { ...decide(withIssues), acceptedIssues: { [withIssues.id]: reasons } }
  const [issue, ...others] = withIssues.issues
  const shot = withIssues.shots.find(({ id }) => issue!.states[id] === "new")!
  const moved = move(draft, withIssues, { ...withIssues, issues: [{ ...issue!, ...change }, ...others] })

  expect(move(draft, withIssues, withIssues).verdicts).toEqual(draft.verdicts)
  expect(moved.verdicts[withIssues.id] ?? {}).not.toHaveProperty(shot.id)
  expect(moved.acceptedIssues[withIssues.id] ?? {}).not.toHaveProperty(issue!.id)
})

it("asks again about an approval whose reason doesn’t fit anymore, because another mode has changed", () => {
  const [issue] = withIssues.issues
  const [first, second] = withIssues.shots
  const inBoth = { ...issue!, states: { [first!.id]: "new" as const, [second!.id]: "new" as const } }
  const from = { ...withIssues, issues: [inBoth] }
  const draft = { ...decide(from), acceptedIssues: { [from.id]: { [issue!.id]: "Fix is planned" } } }
  const to = edit(from, second!.id, { after: { ...second!.after!, url: "/pictures/other.png" } })

  expect(move(draft, from, from).verdicts).toEqual(draft.verdicts)
  expect(move(draft, from, to)).toMatchObject({ verdicts: {}, acceptedIssues: {} })
})

it("keeps what someone already decided and wrote in the newer run", () => {
  const earlier = { ...decide(plain), note: "The old note" }
  const own = { ...decide(plain, "rejected"), note: "The new note" }

  expect(move(earlier, plain, plain, own)).toMatchObject({ verdicts: own.verdicts, note: "The new note" })
  expect(move(earlier, plain, plain)).toMatchObject({ note: "The old note" })
})
