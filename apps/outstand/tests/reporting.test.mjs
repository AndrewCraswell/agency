import assert from "node:assert/strict"
import { test } from "node:test"
import { privateLink } from "../src/adapters/server/privateLink.server.ts"
import { addSampleReport } from "../src/adapters/server/sampleReport.server.ts"
import { recurringDrafts, duePeriod, deliverySchedules, nextDelivery } from "../src/application/reportRecurrence.ts"
import { clientCopy } from "../src/domain/clientCopy.ts"
import { emptyOrganization, organizationSchema, hasValidReferences } from "../src/domain/model.ts"
import { newWorkspace, createPost } from "../src/domain/posts.ts"

function organization() {
  const w = emptyOrganization("Agency")
  w.workspaces.push(newWorkspace("Coffee"))
  addSampleReport(w)

  return w
}

await test("only the selected report measures and sections reach a client", () => {
  const w = organization()
  const r = w.reports[0]
  const copy = clientCopy(w, r)
  assert.equal(copy.groups[0].rows[0].value, "18 of 18")
  assert.equal(JSON.stringify(copy).includes(r.recipient), false)
  assert.equal(JSON.stringify(copy).includes(r.id), false)
  r.sections = ["Clicks"]

  for (const name of ["deliveryNotes", "channels", "boost", "showNext", "compare"]) {
    w.preferences[name + "-" + r.id] = "off"
  }

  const privateCopy = clientCopy(w, r)
  assert.equal(privateCopy.next, "")
  assert.equal(privateCopy.groups.length, 0)
  assert.equal(privateCopy.metrics.length, 1)
  assert.equal(privateCopy.metrics[0].label, "Link clicks")
  assert.equal(privateCopy.metrics[0].detail, undefined)
})

await test("connection requests and report signatures cannot be used interchangeably", async () => {
  const id = crypto.randomUUID()
  const reports = privateLink("report")
  const url = new URL(await reports.link("http://localhost", "test", id))
  assert.equal(url.search, "")
  const token = url.hash.slice(1)
  assert.equal(await reports.verify(token, "test"), id)
  assert.equal(await reports.verify(token, "other"), undefined)
  assert.equal(await privateLink("connection-portal").verify(token, "test"), undefined)
})

await test("monthly drafts wait for 9 AM Pacific even across DST and a weekend", () => {
  const [weekday, monday] = deliverySchedules
  assert.equal(duePeriod(new Date("2026-08-03T15:59:00Z"), weekday), undefined)
  assert.equal(duePeriod(new Date("2026-08-03T16:00:00Z"), weekday), "July 2026")
  assert.equal(duePeriod(new Date("2027-01-01T16:59:00Z"), weekday), undefined)
  assert.equal(duePeriod(new Date("2027-01-01T17:00:00Z"), weekday), "December 2026")
  assert.equal(duePeriod(new Date("2027-01-01T17:00:00Z"), monday), undefined)
  assert.equal(duePeriod(new Date("2027-01-04T17:00:00Z"), monday), "December 2026")
})

await test("a due report snapshots one workspace once, without copying last month's commentary", () => {
  const w = organization()
  const now = new Date("2026-08-04T17:00:00Z")
  const source = w.reports[0]
  source.sentAt = undefined
  w.preferences["repeat-" + source.id] = "on"
  assert.equal(recurringDrafts(w, now).reports.length, 1)
  const p = createPost("Text", source.workspaceId, "Launch", "New hours")
  p.status = "Published"
  p.date = "2026-07-12T17:00:00Z"
  w.posts.push(p)
  w.metrics.push({
    id: "metric",
    workspaceId: p.workspaceId,
    post: p.id,
    channel: "LinkedIn",
    reach: 40,
    engagements: 4,
    clicks: 2,
    followers: 1
  })
  const prepared = organizationSchema.parse(recurringDrafts(w, now))
  assert.equal(recurringDrafts(prepared, now).reports.length, 2)
  const latest = prepared.reports[0]
  assert.equal(latest.snapshot.reach, 40)
  assert.equal(latest.period, "July 2026")
  assert.equal(latest.body, "")
  assert.equal(latest.sentAt, undefined)
  assert.equal(latest.recipient, source.recipient)
  assert.equal(latest.sourceReport, source.id)
  assert.equal(w.reports.length, 1)
})

await test("a local uploaded video must belong to the post's client and match its media ID", () => {
  const w = organization()
  const video = createPost("Social", w.workspaces[0].id, "Tour", "Visit")
  const file = crypto.randomUUID() + ".webm"
  const src = "/api/media/" + file
  video.video = true
  video.asset = file
  video.variants.videoSrc = src
  w.media.push({ id: file, workspaceId: video.workspaceId, src, name: "Tour", alt: "", pinned: false })
  w.posts.push(video)
  assert.equal(hasValidReferences(w), true)
  video.variants.videoSrc = "/api/media/" + crypto.randomUUID() + ".webm"
  assert.equal(hasValidReferences(w), false)
  video.variants.videoSrc = src
  w.workspaces.push(newWorkspace("Other"))
  video.workspaceId = w.workspaces[1].id
  assert.equal(hasValidReferences(w), false)
})

await test("monthly reports can run on the fifth or fifteenth at 9 Pacific, including winter time", () => {
  const fifth = "5th at 9 AM Pacific"
  const fifteenth = "15th at 9 AM Pacific"
  const today = new Date("2031-01-05T16:59:00Z")
  assert.equal(duePeriod(today, fifth), undefined)
  assert.equal(nextDelivery(today, fifth, "November 2030"), "Jan 5, 2031")
  assert.equal(duePeriod(new Date(+today + 60000), fifth), "December 2030")
  assert.equal(duePeriod(new Date("2031-07-15T16:00:00Z"), fifteenth), "June 2031")
  assert.equal(nextDelivery(today, fifth, "December 2030"), "Feb 5, 2031")
})
