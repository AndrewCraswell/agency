import assert from "node:assert/strict"
import { test } from "node:test"
import { exportSelection } from "../src/adapters/postExport.ts"
import { applySelection } from "../src/application/postSelection.ts"
import { postLabels } from "../src/domain/labels.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost } from "../src/domain/posts.ts"
import { matchesAccount, reschedule, timeIssue } from "../src/domain/scheduling.ts"

const now = new Date("2030-05-01T12:00")
const morning = "2030-05-02T09:00"
const evening = "2030-05-02T17:00"

function draft(title = "Shop hours", workspaceId = "shop") {
  return { ...createPost("Text", workspaceId, title, "Open at 9"), channels: ["LinkedIn"] }
}

await test("an account filter respects client and destination even with two accounts on one platform", () => {
  const post = draft()
  const main = { workspaceId: "shop", platform: "LinkedIn", id: "business", name: "Shop", state: "Sample" }
  const branch = { ...main, id: "branch" }
  const other = { ...main, id: "other", workspaceId: "other" }
  const accounts = [main, branch, other]
  assert.equal(matchesAccount(post, main, [main, other]), true)
  assert.equal(matchesAccount(post, main, accounts), false)
  post.accountIds = ["branch"]
  assert.equal(matchesAccount(post, branch, accounts), true)
  assert.equal(matchesAccount(post, main, accounts), false)
  assert.equal(matchesAccount(post, other, accounts), false)
  const article = { ...draft(), channels: ["WordPress"], variants: { accountId: "blog" } }
  const blog = { ...branch, platform: "WordPress", id: "blog" }
  assert.equal(matchesAccount(article, blog, [blog]), true)
})

await test("moves reject past, invalid and conflicting times and identify the blocking post", () => {
  const staged = draft()
  const neighbor = { ...draft("New menu"), date: morning }
  assert.match(timeIssue(staged, "2030-05-01T12:00", [], [], now), /future/)
  assert.match(timeIssue(staged, "2030-06-31T10:00", [], [], now), /valid/)
  assert.match(timeIssue(staged, morning, [neighbor], [], now), /New menu.*LinkedIn/)
  assert.equal(timeIssue(staged, morning, [{ ...neighbor, workspaceId: "organization" }], [], now), "")
  assert.equal(timeIssue(staged, morning, [{ ...neighbor, channels: ["Facebook"] }], [], now), "")
  assert.equal(
    timeIssue({ ...staged, accountIds: ["one"] }, morning, [{ ...neighbor, accountIds: ["two"] }], [], now),
    ""
  )
})

await test("rescheduling checks the whole proposed calendar without publishing or bypassing review", () => {
  const a = { ...draft(), date: morning, status: "Scheduled", revision: 7 }
  const b = { ...draft("New menu"), date: evening, status: "In review", clientReview: ["LinkedIn"] }
  const w = { ...emptyOrganization("Owner"), posts: [a, b] }

  const changes = new Map([
    [a.id, evening],
    [b.id, evening]
  ])

  assert.equal(reschedule(w, changes, now), false)
  assert.equal(w.posts[0].date, morning)
  changes.set(b.id, morning)
  assert.equal(reschedule(w, changes, now, { role: "Member", access: "Contributor" }), false)
  assert.equal(reschedule(w, changes, now), true)
  assert.deepEqual(w.posts, [
    { ...a, date: evening },
    { ...b, date: morning }
  ])
  w.posts[1].status = "Published"
  assert.equal(
    reschedule(
      w,
      new Map([
        [a.id, morning],
        [b.id, evening]
      ]),
      now
    ),
    false
  )
  assert.equal(w.posts[0].date, evening)
})

await test("bulk editing updates only selected labels, deduplicates names and preserves article tags", () => {
  const a = { ...draft(), labels: ["Coffee"] }
  const b = { ...draft("Menu"), variants: { tags: "Tips, Recipes" } }
  const hidden = draft("Unselected")
  const w = { ...emptyOrganization("Owner"), posts: [a, b, hidden] }
  const ids = new Set([a.id, b.id])
  assert.equal(applySelection(w, ids, { kind: "label", name: " Coffee ", remove: false }), true)
  assert.deepEqual(a.labels, ["Coffee"])
  assert.deepEqual(b.labels, ["Coffee"])
  assert.equal(hidden.labels, undefined)
  assert.equal(applySelection(w, ids, { kind: "label", name: "coffee", remove: true }), true)
  assert.deepEqual(postLabels(b), ["Tips", "Recipes", "Text"])
  assert.deepEqual(a.labels, [])
})

await test("draft removal and review reject stale selections atomically", () => {
  const a = draft()
  const b = draft("Closed")
  const w = { ...emptyOrganization("Owner"), posts: [a, b] }
  w.preferences[a.workspaceId + "Approval workflow"] = "In order"
  assert.equal(applySelection(w, new Set([a.id, "missing"]), { kind: "delete" }), false)
  assert.equal(applySelection(w, new Set([a.id]), { kind: "review" }), true)
  assert.equal(w.posts[0].status, "In review")
  assert.deepEqual(w.posts[0].clientReview, ["LinkedIn"])
  const both = new Set([a.id, b.id])
  assert.equal(applySelection(w, both, { kind: "review" }), false)
  assert.equal(w.posts[1].status, "Draft")
  assert.equal(applySelection(w, both, { kind: "delete" }), false)
  assert.equal(w.posts.length, 2)
  assert.equal(applySelection(w, new Set([b.id]), { kind: "delete" }), true)
  assert.deepEqual(
    w.posts.map((p) => p.id),
    [a.id]
  )
})

await test("CSV export escapes cells and excludes private notes", () => {
  const p = { ...draft("=NOW()"), body: 'First "line"\nSecond line', notes: ["confidential"] }
  const csv = exportSelection([p], () => "Client, Inc.")
  assert.ok(csv.includes('"Client, Inc."'))
  assert.ok(csv.includes('"\'=NOW()"'))
  assert.ok(csv.includes('"First ""line""\nSecond line"'))
  assert.ok(!csv.includes("confidential"))
})

await test("a new workspace starts with internal review until a client workflow is configured", () => {
  const post = draft()
  const w = { ...emptyOrganization("Owner"), posts: [post] }
  assert.equal(applySelection(w, new Set([post.id]), { kind: "review" }), true)
  assert.equal(w.posts[0].status, "In review")
  assert.deepEqual(w.posts[0].clientReview, [])
})
