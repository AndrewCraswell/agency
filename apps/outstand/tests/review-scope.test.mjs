import assert from "node:assert/strict"
import { test } from "node:test"
import { activityTargets } from "../src/adapters/activityTargets.ts"
import { decideReview } from "../src/application/decideReview.ts"
import { addReviewComment, recordReminder, setCommentResolution } from "../src/application/postTransitions.ts"
import { project } from "../src/domain/access.ts"
import { emptyOrganization, organizationSchema } from "../src/domain/model.ts"
import { commentKey, createPost, newWorkspace } from "../src/domain/posts.ts"
import { wordingChange } from "../src/review/reviewState.ts"

const now = new Date("2035-04-02T10:00:00.000Z")
const email = "reviewer@example.com"

function sample() {
  const document = emptyOrganization("Studio")
  const workspace = newWorkspace("Bluebird")
  document.workspaces = [workspace]
  const identity = { role: "Member", access: "Reviewer", workspaceId: workspace.id, user: "one" }

  const post = {
    ...createPost("Text", workspace.id, "Opening", "Internal body"),
    status: "Approved",
    revision: 4,
    history: [{ ...createPost("Text", workspace.id, "Earlier", "Private draft"), revision: 3 }],
    variants: { LinkedIn: "Welcome", X: "Internal channel" },
    reviewEmails: [email],
    reviewRound: "this round",
    reviewScope: ["LinkedIn"],
    clientReview: ["LinkedIn"],
    previousApproval: { LinkedIn: { caption: "Injected history", revision: 1 } }
  }

  document.posts = [post]

  return { document, post, identity }
}

await test("only comments and votes for the shared round and granted channels reach a reviewer", () => {
  const { document, post, identity } = sample()
  addReviewComment(document, post, "Approved copy", false, now)
  addReviewComment(document, post, "Private comment", true, now)
  const shared = post.comments[0]
  post.comments.push(
    { ...shared, text: "Internal channel", channels: ["LinkedIn", "X"] },
    { ...shared, text: "Old round", round: "before" },
    { ...shared, text: "Old version", revision: 3 },
    { ...shared, text: "Unknown scope", channels: undefined }
  )
  post.approvals = [
    { name: "Hidden approver", role: "Reviewer", revision: 4, channels: ["X"], round: post.reviewRound }
  ]
  const visible = project(document, identity, "Reviewer", email)
  assert.deepEqual(visible.posts[0].channels, ["LinkedIn"])
  assert.deepEqual(
    visible.posts[0].comments.map((c) => c.text),
    ["Approved copy"]
  )
  assert.deepEqual(visible.posts[0].approvals, [])
  assert.deepEqual(visible.posts[0].history, [])
  assert.doesNotMatch(JSON.stringify(visible), /Internal|Private|Hidden|Injected|Unknown scope|Old round|Old version/)
  assert.equal(organizationSchema.safeParse(visible).success, true)
  assert.deepEqual(project(document, identity, "Reviewer", "someone@example.com").posts, [])
  post.reviewMembersOnly = true
  assert.deepEqual(project(document, identity, "Reviewer", email, "guest").posts, [])
})

await test("only the same signed-in member sees the prior caption they approved for this channel", () => {
  const { document, identity, post } = sample()
  const reviewer = { identity, email, name: "Alex" }
  post.asset = "old-photo"
  post.variants[commentKey("LinkedIn")] = "Read more"
  const input = { revision: 1, action: "approve", text: "", post: post.id, channels: ["LinkedIn"] }
  const result = decideReview({ document, revision: 1 }, input, reviewer, now, activityTargets)
  const state = result.document
  const revised = state.posts[0]
  revised.variants.LinkedIn = "Updated copy"
  revised.asset = "replacement"
  revised.variants[commentKey("LinkedIn")] = "Find us here"
  revised.revision++
  revised.reviewRound = "next round"
  revised.clientReview = ["LinkedIn"]
  const current = project(state, identity, "Reviewer", email).posts[0]
  assert.deepEqual(current.previousApproval, {
    LinkedIn: {
      revision: 4,
      caption: "Welcome",
      firstComment: "Read more",
      mediaChanged: true,
      details: { date: "", title: "Opening", descriptions: [""], location: "" }
    }
  })
  assert.deepEqual(current.approvals, [])
  assert.equal(project(state, identity, "Guest", email, "guest").posts[0].previousApproval, undefined)
  assert.equal(project(state, { ...identity, user: "second" }, "Reviewer", email).posts[0].previousApproval, undefined)
  revised.reviewScope = ["X"]
  revised.clientReview = ["X"]
  assert.equal(project(state, identity, "Reviewer", email).posts[0].previousApproval, undefined)
})

await test("resolving a channel comment preserves votes, scope and the original message", () => {
  const { document, post, identity } = sample()
  assert.equal(addReviewComment(document, post, "Too long", false, now, "Facebook"), false)
  assert.ok(addReviewComment(document, post, "Too long", false, now, "LinkedIn"))
  assert.ok(addReviewComment(document, post, "Keep this private", true, now, "LinkedIn"))
  const expected = structuredClone(post)
  assert.equal(setCommentResolution(document, expected, 0, true, now, identity), false)
  assert.ok(setCommentResolution(document, expected, 0, true, now))
  const visible = project(document, identity, "Reviewer", email).posts[0]
  assert.equal(visible.comments.length, 1)
  assert.equal(visible.comments[0].text, "Too long")
  assert.equal(visible.comments[0].resolved.by, "Studio")
  assert.equal(setCommentResolution(document, expected, 0, false, now), false)
  assert.ok(setCommentResolution(document, post, 0, false, now))
  assert.deepEqual(post, expected)
})

await test("a final vote clears only the change request for that version’s newly approved channel", () => {
  const { document, post, identity } = sample()
  delete post.reviewEmails
  post.requiredApprovals = 2
  const status = { status: "Changes requested", revision: 3, detail: "Please revise" }

  const untouched = {
    X: status,
    Facebook: { ...status, status: "Failed" },
    Threads: { ...status, status: "On hold" },
    YouTube: { ...status, status: "Published" }
  }

  post.delivery = { ...untouched, LinkedIn: status }
  const input = { revision: 1, action: "approve", text: "", post: post.id, channels: ["LinkedIn"] }
  const first = decideReview({ document, revision: 1 }, input, { identity, email, name: "Alex" }, now, activityTargets)
  assert.deepEqual(first.document.posts[0].delivery, post.delivery)

  const final = decideReview(
    { document: first.document, revision: 1 },
    input,
    { identity: { ...identity, user: "two" }, email: "second@example.com", name: "Jordan" },
    now,
    activityTargets
  )

  assert.deepEqual(final.document.posts[0].delivery, untouched)
  assert.equal(recordReminder(final.document, post, now), false)
  assert.equal(recordReminder(document, post, now), true)
})

await test("caption comparisons preserve spacing and identify an insertion or deletion without exposing another channel", () => {
  assert.deepEqual(wordingChange("Join us today", "Join us"), { before: "Join us", changed: " today", after: "" })
  assert.deepEqual(wordingChange("Join us", "Join us today"), { before: "Join us", changed: "", after: "" })
  assert.deepEqual(wordingChange("Hello\nall!", "Hello\neveryone!"), { before: "Hello\n", changed: "all!", after: "" })
})
