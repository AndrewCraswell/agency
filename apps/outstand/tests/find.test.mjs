import assert from "node:assert/strict"
import { test } from "node:test"
import { weeklyProgress } from "../src/domain/goals.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { matchingEntries, recentEntries, searchEntries } from "../src/shell/search.ts"
import { priorities, focusItems } from "../src/today/priorities.ts"

const now = new Date("2026-06-09T12:00:00Z")

function setupOrganization() {
  const data = emptyOrganization("Alex")

  const first = newWorkspace("Half Moon"),
    second = newWorkspace("Willow")

  first.goal = 2
  second.goal = 1
  data.workspaces.push(first, second)
  const review = createPost("Text", first.id, "Opening hours", "We’re open")
  review.status = "In review"
  review.requestedAt = "2026-06-08T10:00:00Z"
  review.labels = ["Summer", "Summer"]
  review.date = "2026-06-09T09:00"
  review.variants.LinkedIn = "Try the crème brûlée."
  const late = createPost("Text", second.id, "Willow café", "Menu")
  late.status = "Scheduled"
  late.date = "2026-06-08T09:00"
  data.posts.push(review, late)
  data.accounts.push(
    { id: "social", workspaceId: first.id, name: "Half Moon", platform: "Instagram", state: "Reconnect" },
    { id: "blog", workspaceId: second.id, name: "Willow", platform: "WordPress", state: "Connected" }
  )
  data.conversations.push({
    workspaceId: first.id,
    id: "message",
    kind: "Comment",
    body: "Is there parking?",
    channel: "Instagram",
    notes: [],
    reply: "",
    state: "Open",
    name: "Drew",
    receivedAt: "2026-06-09T11:00:00Z",
    sentiment: "Negative"
  })

  return { data, first, second, review, late }
}

await test("Today ranks pending work by urgency, independent of read flags, and clears resolved actions", () => {
  const { data, first, second, review, late } = setupOrganization()
  const items = priorities(data, now)
  assert.equal(items[0].account, "social")
  assert.deepEqual(
    items.filter((item) => item.overdue).map((item) => item.post.id),
    [late.id, review.id]
  )
  assert.deepEqual(
    focusItems(items).map((item) => item.kind),
    ["Accounts", "Approvals", "Inbox"]
  )
  data.preferences[first.id + "Internal reminder"] = "Never"
  assert.equal(priorities(data, now).find((item) => item.post === review).overdue, undefined)
  review.reviewBy = "2026-06-08T10:00:00Z"
  assert.ok(priorities(data, now).find((item) => item.post === review).overdue)
  data.selected = second.id
  assert.deepEqual(
    priorities(data, now).map((i) => i.post.id),
    [late.id]
  )
  late.status = "Published"
  late.delivery = { LinkedIn: { status: "Failed", detail: "No connection", revision: 1 } }
  assert.equal(priorities(data, now)[0].kind, "Failed")
  late.delivery.LinkedIn.status = "Published"
  data.selected = ""
  data.accounts[0].state = "Connected"
  data.conversations[0].followUps = [{ direction: "outbound", body: "Yes", receivedAt: now.toISOString() }]
  review.status = "Approved"
  assert.deepEqual(priorities(data, now), [])
  review.clientReview = ["LinkedIn"]
  assert.equal(priorities(data, now)[0].action, "View request")
})

await test("weekly targets count cross-posts once and one workspace’s surplus cannot fill another’s gap", () => {
  const { data, first, late } = setupOrganization()
  first.commitments = [{ name: "Blog article", period: "Week", count: 1 }]

  for (const status of ["Draft", "On hold", "Changes requested", "Published"]) {
    data.posts.push({ ...late, status })
  }

  const progress = weeklyProgress(data.workspaces, data.posts, new Date(2026, 5, 8))
  assert.equal(progress.percent, 67)
  assert.equal(progress.remaining, 1)
  assert.equal(progress.goals[0].goals[1].remaining, 1)
  assert.equal(progress.goals[1].goals[0].actual, 2)
})

await test("search matches channels, accents, labels, tags, connected sites and exact reviewer grants", () => {
  const { data, first, second, review } = setupOrganization()
  data.media.push({
    id: "photo",
    workspaceId: first.id,
    name: "Sign",
    tags: ["Brûlée"],
    alt: "",
    pinned: false,
    src: "/art/sign.png"
  })
  const session = { role: "Owner", access: "Owner" }

  const member = {
    name: "Ana",
    email: "ana@sample.test",
    role: "Member",
    id: "ana",
    grants: { [first.id]: "Reviewer" }
  }

  const directory = { members: [member], invitations: [] }
  const all = searchEntries(data, session, directory)
  assert.deepEqual(
    matchingEntries(all, "BRULEE").map((item) => item.type),
    ["post", "media"]
  )
  assert.equal(matchingEntries(all, "WordPress")[0].page, "05.01")
  assert.equal(matchingEntries(all, "label:SUMMER")[0].post.id, review.id)
  assert.equal(matchingEntries(all, "Summer label")[0].subtitle, "1 post")
  assert.equal(matchingEntries(all, "reviewer ana")[0].record, member.email)
  assert.equal(matchingEntries(all, "parking")[0].record, "message")
  const remembered = ["post " + review.id, "conversation message"]
  assert.equal(recentEntries(all, remembered, data, now)[0].title, review.title)
  data.selected = second.id
  const scoped = searchEntries(data, session, directory)
  assert.deepEqual(recentEntries(scoped, remembered, data, now), [])
  assert.equal(matchingEntries(scoped, "ana").length, 0)
  assert.equal(matchingEntries(scoped, "Half Moon")[0].type, "workspace")
})

await test("restricted users do not get elevated search results or priorities even with an unfiltered workspace", () => {
  const { data, first, second } = setupOrganization()
  const session = { role: "Member", access: "Contributor", workspaceId: first.id }
  const records = searchEntries(data, session)
  assert.equal(
    records.some((item) => ["account", "person", "conversation"].includes(item.type)),
    false
  )
  assert.equal(
    records.some((item) => item.workspaceId === second.id),
    false
  )
  assert.deepEqual(priorities(data, now, session), [])
  const reviewer = { ...session, access: "Reviewer" }
  assert.deepEqual(searchEntries(data, reviewer), [])
})

await test("Today flags expiring destinations and only counts posts for that account", () => {
  const { data, first } = setupOrganization()
  const expiry = new Date(now.getTime() + 3 * 86400000)

  const entry = {
    id: "coffee",
    workspaceId: first.id,
    platform: "Instagram",
    name: "Coffee",
    state: "Connected",
    expiresAt: expiry.toISOString()
  }

  data.accounts.push(entry, { ...entry, id: "bakery", name: "Bakery", expiresAt: undefined })
  const post = data.posts[0]

  data.posts = ["coffee", "bakery"].map((id) => ({
    ...post,
    id,
    workspaceId: first.id,
    channels: ["Instagram"],
    status: "Scheduled",
    date: expiry.toISOString(),
    accountIds: [id],
    variants: {}
  }))

  const issue = (at) => priorities(data, at).find((item) => item.account === entry.id)
  assert.equal(issue(now).title, "Instagram access expires in 3 days")
  assert.equal(issue(now).time, "1 scheduled post")
  assert.equal(issue(expiry).title, "Instagram disconnected")
  entry.expiresAt = new Date(now.getTime() + 8 * 86400000).toISOString()
  assert.equal(issue(now), undefined)
})
