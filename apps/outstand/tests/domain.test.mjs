import assert from "node:assert/strict"
import { test } from "node:test"
import { accountChoices } from "../src/connections/request.ts"
import { emptyOrganization, hasValidReferences, platformSchema } from "../src/domain/model.ts"
import { createPost, moveReviewedPosts, reviewError, updatePost, newWorkspace } from "../src/domain/posts.ts"
import { metricsCsv } from "../src/domain/reports.ts"

await test("bulk review rejects the entire selection on missing, ineligible or invalid posts", () => {
  const a = createPost("Text", "one", "Opening", "Today")
  const b = createPost("Text", "one", "Closing", "Tomorrow")
  const posts = [a, b]
  const ids = posts.map((p) => p.id)
  b.variants.X = "x".repeat(281)
  assert.equal(moveReviewedPosts(posts, ids, "Draft"), false)
  assert.equal(a.status, "Draft")
  b.variants.X = "Tomorrow"
  assert.equal(moveReviewedPosts(posts, [...ids, "gone"], "Draft"), false)
  assert.equal(moveReviewedPosts(posts, ids, "Draft"), true)
  assert.equal(moveReviewedPosts(posts, ids, "Draft"), false)
  assert.equal(moveReviewedPosts(posts, ids, "In review"), true)
  assert.deepEqual(
    posts.map((p) => p.status),
    ["Approved", "Approved"]
  )
})

await test("post content owns the revision, independently of review and scheduling", () => {
  const organization = emptyOrganization("A")
  const p = createPost("Article", "one", "Opening", "Today")
  const original = updatePost(organization, p)
  assert.equal(reviewError(original), "")
  const second = updatePost(organization, { ...p, body: "New text" })
  const scheduled = updatePost(organization, { ...second, status: "Scheduled", date: "2038-01-01T12:00" })
  assert.equal(scheduled.revision, 2)
  assert.deepEqual(
    scheduled.history.map(({ body, revision }) => [body, revision]),
    [["Today", 1]]
  )
  assert.equal(updatePost(organization, { ...scheduled, alt: "New alt" }).revision, 3)
})

await test("workspace links cannot cross clients and collection identifiers are unique", () => {
  const w = emptyOrganization("Team")

  const a = newWorkspace("One"),
    b = newWorkspace("Two")

  w.workspaces.push(a, b)
  const p = createPost("Social", a.id, "New", "Body")
  w.posts.push(p)
  w.media.push({ id: "photo", workspaceId: b.id, src: "/art/test.png", name: "Photo", pinned: false, alt: "" })
  assert.equal(hasValidReferences(w), true)
  p.asset = "photo"
  assert.equal(hasValidReferences(w), false)
  p.asset = ""
  w.posts.push(p)
  assert.equal(hasValidReferences(w), false)
})

await test("provider choices and report exports have explicit boundaries", () => {
  assert.equal(platformSchema.safeParse("linkedin").success, true)
  assert.equal(platformSchema.safeParse("unknown").success, false)
  const row = { workspaceId: "coffee", post: "latte", channel: '=SUM(1,2)"', reach: 42, engagements: 4, clicks: 1 }
  assert.equal(metricsCsv([row]).split("\r\n")[1], '"\'=SUM(1,2)""",42,4,1,"coffee","latte"')
})

await test("setup and account requests suggest only outstanding platforms for the selected workspace", () => {
  const data = emptyOrganization("Organization")
  data.preferences["request-one"] = "Instagram,Google Business,Instagram,WordPress,Slack"
  data.accounts = [
    { id: "ig", workspaceId: "one", name: "Cafe", platform: "Instagram", state: "Connected" },
    { id: "other", workspaceId: "two", name: "Other", platform: "Google Business", state: "Connected" }
  ]
  const choices = accountChoices(data, "one")
  assert.deepEqual(choices.remaining, ["Google Business", "Slack"])
  assert.deepEqual(choices.requestable, ["Google Business"])
  assert.deepEqual(Array.from(choices.connected), ["Instagram"])
})
