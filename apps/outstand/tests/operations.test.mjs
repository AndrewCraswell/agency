import assert from "node:assert/strict"
import { test } from "node:test"
import { moveConversation, saveReply } from "../src/application/conversations.ts"
import { saveFirstWeek } from "../src/application/firstWeek.ts"
import { OrganizationSession } from "../src/application/organizationSession.ts"
import { approveBatch, reviewHeld, recoverTime } from "../src/application/postTransitions.ts"
import {
  createReport,
  refreshReport,
  updateReport,
  configureDelivery,
  appendComparison
} from "../src/application/reportDrafts.ts"
import { configureOrganization, saveBrand, setPostingGoals } from "../src/application/workspaces.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"

function setupOrganization() {
  const w = emptyOrganization("Owner")
  const workspace = newWorkspace("Coffee")
  configureOrganization(w, "Organization", workspace, "https://coffee.example")
  const post = createPost("Text", workspace.id, "Holiday hours", "We open early.")

  return { w, workspace, post }
}

const now = new Date("2026-06-01T12:00:00Z")

await test("onboarding saves scoped private drafts and only changes the intended client fields", () => {
  const { w, workspace, post } = setupOrganization()
  setPostingGoals(w, [{ id: workspace.id, goal: 6 }])
  assert.equal(saveBrand(w, workspace.id, { site: "https://cafe.example", voice: "Direct" }), true)
  assert.equal(w.workspaces[0].goal, 6)
  assert.equal(w.workspaces[0].voice, "Direct")
  assert.equal(saveFirstWeek(w, "another", [post]), false)
  assert.equal(w.posts.length, 0)
  assert.equal(saveFirstWeek(w, workspace.id, [post]), true)
  assert.notEqual(w.posts[0].id, post.id)
  assert.equal(w.posts[0].status, "Draft")
  assert.equal(w.preferences["first-week-" + workspace.id], w.posts[0].id)
})

await test("reviewing held posts is atomic, revision checked, and uses one approval time", () => {
  const { w, workspace, post } = setupOrganization()
  const first = { ...post, status: "On hold", date: "2026-06-10T10:00" }
  const second = { ...first, id: "second", date: "2026-05-10T11:00" }
  w.posts = [first, second]
  const selected = structuredClone(w.posts)
  assert.equal(reviewHeld(w, workspace.id, selected, {}, now), false)
  assert.equal(first.status, "On hold")
  const times = { second: "2026-06-12T10:00" }
  assert.equal(reviewHeld(w, workspace.id, selected, times, now, { access: "Contributor" }), false)
  assert.equal(reviewHeld(w, workspace.id, selected, times, now), true)
  assert.equal(second.date, times.second)
  assert.equal(approveBatch(w, selected, now), false)
  const current = structuredClone(w.posts)
  assert.equal(approveBatch(w, current, now), true)
  assert.ok(w.posts.every((item) => item.status === "Approved" && item.requestedAt === now.toISOString()))
  assert.equal(recoverTime(w, first, times.second, now), false)
  assert.equal(recoverTime(w, first, "2026-06-15T10:00", now), true)
  assert.equal(w.posts[0].status, "Scheduled")
})

await test("a rejected command cannot generate a write, audit event, or optimistic change", async () => {
  const { w } = setupOrganization()

  const session = new OrganizationSession({
    open: async () => ({ revision: 1, document: w, demo: true }),
    commit: async () => {
      throw new Error("unexpected save")
    }
  })

  await session.open(new AbortController().signal)
  const before = session.snapshot()
  assert.equal(
    session.change((document) => {
      document.name = "discarded"

      return false
    }, "Rejected"),
    false
  )
  assert.equal(await session.flush(), true)
  assert.equal(session.snapshot(), before)
})

await test("a stale inbox move cannot reopen a conversation after a reply is resolved", () => {
  const { w } = setupOrganization()
  w.conversations.push({ id: "thread", state: "Open" })
  saveReply(w, "thread", "Draft only", true)
  assert.equal(moveConversation(w, "thread", "Open", "Later"), false)
  assert.equal(w.conversations[0].state, "Done")
  assert.equal(w.conversations[0].reply, "Draft only")
})

await test("report operations share the same lock after a snapshot is sent", () => {
  const { w, workspace } = setupOrganization()

  const options = {
    layout: "Editorial",
    target: "",
    goal: "Clicks",
    sections: ["Reach"],
    deliveryNotes: true,
    boost: false
  }

  assert.equal(
    createReport(
      w,
      { workspaceId: workspace.id, title: "May in review", period: "May 2026", options, parts: { compare: true } },
      now
    ),
    true
  )
  const report = w.reports[0]
  const input = { title: "Results", body: "Strong month", steps: "Repeat", notes: true }
  assert.equal(updateReport(w, report.id, input, now), true)
  report.sentAt = now.toISOString()
  const before = structuredClone(w)
  assert.equal(appendComparison(w, report.id, "More"), false)
  assert.equal(refreshReport(w, report.id, now), false)
  assert.equal(updateReport(w, report.id, { ...input, title: "Changed" }, now), false)
  assert.equal(configureDelivery(w, report.id, { recipient: "a@example.test" }), false)
  assert.deepEqual(w, before)
})
