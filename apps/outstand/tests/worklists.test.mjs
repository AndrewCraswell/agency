import assert from "node:assert/strict"
import { test } from "node:test"
import { plannerSelection } from "../src/application/postSelection.ts"
import { reviewQueue } from "../src/application/reviewQueue.ts"
import { approvalProgress, remainingChannels } from "../src/domain/approval.ts"
import { weeklyPlan } from "../src/domain/goals.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"

function post(title, status, date, channels = ["LinkedIn"]) {
  return { ...createPost("Text", "shop", title, "Caption"), status, date, channels }
}

await test("weekly slots count cross-posts once and suggest only future openings below the goal", () => {
  const shop = { ...newWorkspace("Shop"), id: "shop", goal: 3 }

  const posts = [
    post("Live", "Published", "2026-06-08T12:00", ["LinkedIn", "X"]),
    post("Held", "On hold", "2026-06-10T09:00"),
    post("Draft", "Draft", "2026-06-11T12:00"),
    post("Next", "Scheduled", "2026-06-15T12:00")
  ]

  const plan = weeklyPlan([shop], posts, new Date(2026, 5, 8), new Date(2026, 5, 10))
  assert.equal(plan.progress.planned, 1)
  assert.equal(plan.statusCounts.get("On hold"), 1)
  assert.deepEqual(
    plan.rows[0].slots.filter((slot) => slot.suggested).map((slot) => slot.date),
    ["2026-06-11", "2026-06-12"]
  )
})

await test("review navigation and counts apply the same account and queue rules", () => {
  const accounts = ["LinkedIn", "X"].map((platform) => ({ platform, id: platform, workspaceId: "shop" }))
  const text = post("Text", "In review", "")
  const other = post("Other", "In review", "", ["X"])
  const waiting = { ...post("Workspace", "Approved", ""), clientReview: ["LinkedIn"] }
  const queue = reviewQueue([text, other, waiting], accounts, "In review", "LinkedIn")
  assert.deepEqual(queue.items, [text])
  assert.deepEqual(queue.byStatus("With clients"), [waiting])
  assert.deepEqual(queue.byStatus("Approved"), [])
  assert.equal(queue.nextForAccount("X", text), other)
  assert.equal(queue.nextForAccount("", text), text)
})

await test("the planner and the review policy count distinct reviewers on the current round and revision", () => {
  const vote = { role: "Reviewer", reviewer: "one", revision: 2, round: "current", channels: ["LinkedIn", "X"] }

  const item = {
    ...post("Release", "Approved", "", ["LinkedIn", "X"]),
    revision: 2,
    reviewRound: "current",
    requiredApprovals: 2,
    clientReview: ["LinkedIn", "X"],
    approvals: [
      vote,
      vote,
      { ...vote, reviewer: "two", channels: ["X"] },
      { ...vote, reviewer: "three", revision: 1 },
      { ...vote, reviewer: "four", round: "old" }
    ]
  }

  assert.deepEqual(
    approvalProgress(item).map((entry) => entry.approved),
    [1, 2]
  )
  assert.deepEqual(remainingChannels(item), ["LinkedIn"])
})

await test("bulk selection ignores hidden posts and only selects eligible drafts by default", () => {
  const w = emptyOrganization("Organization")
  const draft = post("Draft", "Draft", "")
  const live = post("Live", "Published", "2026-06-08T10:00")
  const result = plannerSelection(w, [draft, live], [draft.id, "filtered-out"], false)
  assert.deepEqual(result.visible, [draft])
  assert.deepEqual(result.eligible, [draft.id])
  assert.equal(result.all, true)
  assert.equal(result.some, false)
})
