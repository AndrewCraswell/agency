import assert from "node:assert/strict"
import { test } from "node:test"
import { matchesMedia, organizeMedia, postTemplate, templateDraft, templateFields } from "../src/application/library.ts"
import { configureDelivery } from "../src/application/reportDrafts.ts"
import { setRecurrence, deliverySchedules } from "../src/application/reportRecurrence.ts"
import { matchingRequest } from "../src/connections/request.ts"
import { emptyOrganization, hasValidReferences } from "../src/domain/model.ts"
import { busiestSlot, createPost, captionMeter } from "../src/domain/posts.ts"
import { measurementPeriod } from "../src/domain/reportSnapshot.ts"
import { hourlyPlacement, weekWindow } from "../src/planner/calendar.ts"

await test("a busy week prioritizes volume and breaks ties in favor of unfinished posts", () => {
  const sent = { date: "2027-01-01T00:00", status: "Published" }
  const next = { date: "2027-01-20T09:00", status: "Scheduled" }
  const history = Array.from({ length: 6 }, () => ({ ...sent }))
  const upcoming = Array.from({ length: 6 }, () => ({ ...next }))

  assert.equal(busiestSlot([...history, ...upcoming]), upcoming[0])
  assert.equal(busiestSlot([...upcoming, ...history]), upcoming[0])
  assert.equal(busiestSlot([...history, ...upcoming, sent]), history[0])
  assert.equal(busiestSlot([sent]), sent)
  assert.equal(busiestSlot([]), undefined)
})

await test("calendar positions preserve later bookings across an hour boundary", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map((day) => weekWindow(0, day)),
    [2, 1, 2, 2, 2, 2, 2]
  )
  assert.equal(weekWindow(1, 5), 0)
  const entry = (time) => ({ date: "2026-11-01T" + time, asset: "image" })

  const [photo, late, stack, next] = hourlyPlacement(
    [[entry("07:15")], [entry("09:59")], [entry("10:05"), entry("10:30")], [entry("11:30")]],
    7
  )

  assert.equal(photo.tall, true)
  assert.equal(late.tight, true)
  assert.ok(late.start + late.height < stack.start)
  assert.equal(stack.start, 198)
  assert.equal(next.start, 297)
})

await test("shared character counts exclude customized captions and protect the tightest remaining limit", () => {
  const post = createPost("Text", "w", "Hours", "hello")
  assert.deepEqual(captionMeter(post, "Shared"), { channel: "X", count: 5, limit: 280 })
  post.variants.X = "https://example.org"
  assert.equal(captionMeter(post, "X").count, 23)
  assert.equal(captionMeter(post, "Shared").channel, "LinkedIn")
  post.variants.LinkedIn = "Custom"
  assert.equal(captionMeter(post, "Shared"), undefined)
})

await test("template fields replace every occurrence literally while keeping the source independent", () => {
  const original = postTemplate(createPost("Text", "w", "Special", "{Drink} for {price}. Try {Drink}!"))
  assert.deepEqual(templateFields(original), ["Drink", "price"])
  const fields = new Map([["Drink", "Tea"]])
  assert.equal(templateDraft("w", original, fields), undefined)
  fields.set("price", "$&")
  const post = templateDraft("w", original, fields)
  assert.equal(post.body, "Tea for $&. Try Tea!")
  post.channels.pop()
  assert.equal(original.channels.length, 2)
  assert.equal(original.body, "{Drink} for {price}. Try {Drink}!")
})

await test("organizing a selection is atomic and scoped to one workspace", () => {
  const photo = { workspaceId: "w", id: "a", name: "Tea", tags: ["summer"] }
  const other = { ...photo, workspaceId: "x", id: "b" }
  const media = [photo, other]
  assert.equal(organizeMedia(media, "w", new Set(["a", "b"]), "Shop", []), false)
  assert.equal(organizeMedia(media, "w", new Set(["a"]), "Shop", ["a".repeat(41)]), false)
  assert.equal(photo.folder, undefined)
  assert.ok(organizeMedia(media, "w", new Set(["a"]), "Shop", ["iced", "summer"]))
  assert.deepEqual(photo.tags, ["summer", "iced"])
  assert.equal(matchesMedia(photo, "Shop ICED Tea"), true)
  assert.equal(matchesMedia(other, "Shop ICED Tea"), false)
})

await test("resume only a pending request with precisely the remaining platforms", () => {
  const active = {
    status: "pending",
    inviteUrl: "https://example.test",
    steps: [
      { platform: "instagram", connected: true },
      { platform: "googlebusiness", connected: false }
    ]
  }

  const names = ["Google Business"]
  assert.equal(matchingRequest([active], names), active)
  assert.equal(matchingRequest([{ ...active, status: "expired" }], names), undefined)
  assert.equal(matchingRequest([active], ["Instagram", ...names]), undefined)
  assert.equal(matchingRequest([active], []), undefined)
})

await test("historical comparisons never replace a missing month with all dates", () => {
  const posts = ["2025-12", "2026-02"].map((date) => ({
    ...createPost("Text", "w"),
    status: "Published",
    date: date + "-10T08:00"
  }))

  const rows = posts.map((p) => ({ post: p.id, workspaceId: "w", channel: "LinkedIn", reach: 0 }))
  assert.deepEqual(measurementPeriod(posts, rows, "January 2026").metrics, [])
  assert.equal(measurementPeriod(posts, rows, "February 2026").previous, undefined)
  assert.deepEqual(measurementPeriod(posts, rows, "February 2026", "December 2025").previous, [rows[0]])
  assert.equal(measurementPeriod(posts, rows, "December 2025", "February 2026").previous, undefined)
  assert.equal(measurementPeriod(posts, rows, "All dates").metrics.length, 2)
})

await test("submitted templates must have distinct IDs and use the workspace's own images", () => {
  const data = emptyOrganization("Agency")
  const template = { id: "card", branding: { logo: "mark" }, asset: "photo" }
  const templates = [template]
  data.workspaces = [{ id: "w", templates }, { id: "other" }]
  const mark = { workspaceId: "w", id: "mark", src: "/art/mark.png" }
  data.media = [mark, { workspaceId: "w", id: "photo", src: "/art/photo.jpg" }]
  assert.ok(hasValidReferences(data))
  templates.push({ ...template })
  assert.equal(hasValidReferences(data), false)
  templates.pop()
  mark.workspaceId = "other"
  assert.equal(hasValidReferences(data), false)
  mark.workspaceId = "w"
  mark.src = "/art/clip.mp4"
  assert.equal(hasValidReferences(data), false)
})

await test("only one schedule can run for each workspace and pausing keeps the report intact", () => {
  const data = emptyOrganization("Agency")
  data.workspaces = [{ id: "w" }]
  data.reports = ["a", "b"].map((id) => ({ id, workspaceId: "w" }))
  const config = { schedule: deliverySchedules[0], review: true, repeat: true, pdf: false, recipient: "", date: "" }
  assert.ok(configureDelivery(data, "a", config))
  assert.equal(configureDelivery(data, "b", config), false)
  assert.ok(setRecurrence(data, "a", false))
  assert.equal(data.preferences["repeat-a"], "paused")
  assert.ok(configureDelivery(data, "b", config))
  assert.ok(configureDelivery(data, "a", { ...config, pdf: true }))
  assert.equal(data.preferences["repeat-a"], "paused")
  assert.equal(data.preferences["attachPdf-a"], "on")
  assert.equal(setRecurrence(data, "a", true), false)
  assert.ok(setRecurrence(data, "b", false))
  assert.ok(setRecurrence(data, "a", true))
  assert.equal(data.preferences["schedule-a"], deliverySchedules[0])
  assert.ok(hasValidReferences(data))
  data.preferences["repeat-b"] = "on"
  assert.equal(hasValidReferences(data), false)
})
