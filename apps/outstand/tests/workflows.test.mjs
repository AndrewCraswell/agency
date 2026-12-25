import assert from "node:assert/strict"
import { test } from "node:test"
import { addSampleReport } from "../src/adapters/server/sampleReport.server.ts"
import { reviewWording, suggest, voiceExamples } from "../src/application/writing.ts"
import { project } from "../src/domain/access.ts"
import { recordSampleMessage } from "../src/domain/conversation.ts"
import { emptyOrganization, organizationSchema, hasValidReferences } from "../src/domain/model.ts"
import { createPost, newWorkspace, updatePost, channelPost, reviewError } from "../src/domain/posts.ts"
import { comparison, previousMonthLabel } from "../src/domain/reports.ts"
import { captureResults, measurementPeriod, reportDelivery } from "../src/domain/reportSnapshot.ts"

await test("the May delivery stays at 18 published posts after the planner and goals change", () => {
  const w = emptyOrganization("Organization")
  const workspace = newWorkspace("Northwind Coffee")
  w.workspaces.push(workspace)
  addSampleReport(w)
  const report = organizationSchema.parse(w).reports[0]
  workspace.commitments = [{ name: "Blog article", period: "Month", count: 7 }]
  const delivery = reportDelivery(w, report)
  assert.equal(delivery.published, 18)
  assert.equal(delivery.planned, 18)
  assert.deepEqual(delivery.formats, { Social: 12, Text: 5, Article: 1 })
  assert.equal(delivery.videos, 4)
  assert.equal(delivery.rows.length, 4)
  assert.deepEqual(delivery.rows.at(-1), { name: "Blog articles", goal: 2, published: 1, pending: 1 })
  assert.equal(reportDelivery(w, { ...report, snapshot: { ...report.snapshot, delivery: undefined } }), undefined)
  assert.equal(reportDelivery(w, { ...report, snapshot: undefined }), undefined)
  report.snapshot.delivery.published = 0
  assert.equal(organizationSchema.safeParse({ ...w, reports: [report] }).success, false)
})

await test("reviewers get just the selected versions and media, including explicit text only", () => {
  const w = emptyOrganization("Organization")
  const workspace = newWorkspace("A")
  const other = newWorkspace("B")
  w.workspaces = [workspace, other]
  w.media = ["private", "second", "shared", "elsewhere"].map((id) => ({
    id,
    workspaceId: id === "elsewhere" ? other.id : workspace.id,
    name: id,
    alt: "",
    src: "/art/" + id + ".png",
    pinned: false
  }))
  const post = createPost("Social", workspace.id, "Opening", "Original")
  Object.assign(post, {
    asset: "private",
    status: "Approved",
    clientReview: ["LinkedIn", "Facebook"],
    variants: {
      Facebook: "For clients",
      LinkedIn: "LinkedIn version",
      firstComment: "Private",
      "firstComment-Facebook": "Public"
    },
    channelMedia: {
      LinkedIn: [],
      Facebook: [{ asset: "shared", alt: "Client only" }],
      Instagram: [{ asset: "second", alt: "Internal" }]
    }
  })
  w.posts.push(post)
  assert.ok(hasValidReferences(w))
  const visible = project(w, { role: "Member", access: "Reviewer", workspaceId: workspace.id }, "Reviewer")
  assert.deepEqual(
    visible.media.map((m) => m.id),
    ["shared"]
  )
  assert.equal(visible.posts[0].asset, "")
  assert.equal(visible.posts[0].variants.firstComment, undefined)
  assert.equal(visible.posts[0].variants["firstComment-Facebook"], "Public")
  assert.equal(visible.posts[0].channelMedia.Instagram, undefined)
  assert.equal(channelPost(visible.posts[0], "Facebook").alt, "Client only")
  assert.equal(channelPost(post, "LinkedIn").asset, "")
  assert.equal(channelPost(post, "X").asset, "private")
  const edited = structuredClone(post)
  edited.channelMedia.Instagram = []
  assert.match(reviewError(edited), /media for Instagram/)
  assert.equal(updatePost(w, edited).revision, 2)
  edited.channelMedia.LinkedIn = [{ asset: "elsewhere", alt: "" }]
  assert.equal(hasValidReferences(w), false)
  edited.channelMedia.LinkedIn = [
    { asset: "shared", alt: "" },
    { asset: "shared", alt: "" }
  ]
  assert.equal(hasValidReferences(w), false)
})

await test("a simulated response reopens a resolved conversation without clearing a later draft or notes", () => {
  const w = emptyOrganization("Organization")
  const timestamp = new Date().toISOString()
  const thread = { id: "a", state: "Open", notes: ["Internal"], reply: "draft" }
  w.conversations = [{ id: "b" }, thread]
  w.preferences["resolve-reply-a"] = "yes"
  assert.equal(recordSampleMessage(w, "a", "   ", "outbound", timestamp), false)
  assert.ok(recordSampleMessage(w, "a", " Hello ", "outbound", timestamp))
  assert.equal(thread.state, "Done")
  assert.equal(thread.reply, "")
  assert.equal(w.preferences["resolve-reply-a"], undefined)
  thread.reply = "Later"
  assert.ok(recordSampleMessage(w, "a", "Thanks", "inbound", timestamp))
  assert.equal(w.conversations[0].id, "a")
  assert.equal(thread.state, "Open")
  assert.deepEqual(thread.notes, ["Internal"])
  assert.equal(thread.reply, "Later")
  assert.deepEqual(
    thread.followUps.map((m) => [m.direction, m.body]),
    [
      ["outbound", "Hello"],
      ["inbound", "Thanks"]
    ]
  )
})

await test("month comparison skips gaps and freezes scoped results with the right calendar length", () => {
  const w = emptyOrganization("Organization")
  const workspace = newWorkspace("Sample")
  w.workspaces = [workspace]
  const time = new Date().toISOString()

  const add = (date, workspaceId, reach) => {
    const post = createPost("Text", workspaceId, "Post", "Body")
    post.date = date + "T12:00:00.000Z"
    post.status = "Published"
    w.posts.push(post)
    w.metrics.push({
      id: post.id,
      post: post.id,
      workspaceId,
      channel: "LinkedIn",
      followers: reach,
      reach,
      clicks: 0,
      engagements: 1,
      dailyReach: { [date]: reach }
    })
  }

  add("2024-02-24", workspace.id, 30)
  add("2024-02-02", workspace.id, 0)
  add("2024-01-03", workspace.id, 12)
  add("2023-11-15", workspace.id, 9)
  add("2024-02-24", "other", 8000)
  assert.equal(previousMonthLabel("January 2024"), "December 2023")
  assert.equal(measurementPeriod(w.posts, w.metrics, "January 2024").previous, undefined)
  assert.equal(captureResults(w, workspace.id, "March 2024", time), undefined)
  const snapshot = captureResults(w, workspace.id, "February 2024", time)
  w.metrics[0].reach = 888
  w.posts[0].status = "Draft"
  assert.equal(snapshot.delivery.published, 2)
  assert.equal(snapshot.delivery.formats.Text, 2)
  assert.equal(snapshot.delivery.rows.find((r) => r.name === "LinkedIn").published, 2)
  assert.equal(snapshot.reach, 30)
  assert.equal(snapshot.followers, 30)
  assert.equal(snapshot.previous.reach, 12)
  assert.equal(snapshot.dailyReach.length, 29)
  assert.equal(snapshot.dailyReach[0], null)
  assert.equal(snapshot.dailyReach[1], 0)
  assert.equal(snapshot.dailyReach[23], 30)
  assert.equal(snapshot.topPosts.length, 2)
  assert.equal(comparison(4, 0), "+4 from zero")
  w.reports = [
    {
      id: "r",
      title: "Results",
      period: "February 2024",
      sections: ["Reach"],
      body: "",
      workspaceId: workspace.id,
      recipient: "",
      snapshot
    }
  ]
  assert.deepEqual(organizationSchema.parse(w).reports[0].snapshot, snapshot)
  assert.equal(reportDelivery(w, w.reports[0]).published, 2)
  assert.equal(reportDelivery(w, { ...w.reports[0], snapshot: undefined }).published, 1)
})

await test("preferred wording checks whole phrases in a single pass and ignores links, hashtags and handles", () => {
  const rules = [
    { avoid: "deal", prefer: "offer" },
    { avoid: "deal today", prefer: "today’s special" },
    { avoid: "offer", prefer: "special" },
    { avoid: "$5", prefer: "$10" }
  ]

  assert.equal(
    reviewWording("Deal today! Ideal deal $5. @deal #deal https://store.test/deal sales@deal.co", rules),
    "today’s special! Ideal offer $10. @deal #deal https://store.test/deal sales@deal.co"
  )
})

await test("rewrites use only an installed model, pass the chosen brand and release the session on errors", async () => {
  let destroyed = 0
  let calls = 0

  const model = {
    availability: () => "downloadable",
    create: () => {
      calls++

      return {
        prompt: (value) => {
          assert.match(value, /Specific/)

          return " Revised "
        },
        destroy: () => destroyed++
      }
    }
  }

  const brand = { voice: "Specific" }
  const input = { brand, text: "Draft", examples: [], reply: false, channel: "LinkedIn", shorter: false }
  await assert.rejects(suggest(model, input), /unavailable/)
  assert.equal(calls, 0)
  model.availability = () => "available"
  assert.equal(await suggest(model, { ...input, shorter: true }), "Revised")
  await assert.rejects(suggest(model, { ...input, brand: { voice: "Other" } }))
  assert.equal(destroyed, 2)
})

await test("brand examples only contain published writing from the selected workspace and channel", () => {
  const published = {
    ...createPost("Social", "first", "Title", "Shared"),
    status: "Published",
    variants: { LinkedIn: "For LinkedIn" }
  }

  const posts = [
    published,
    { ...published, workspaceId: "other" },
    { ...published, status: "Draft" },
    { ...published, channels: ["Instagram"] }
  ]

  assert.deepEqual(voiceExamples(posts, "first", "LinkedIn"), ["For LinkedIn"])
})
