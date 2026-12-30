import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { expect } from "@playwright/test"
import { coverage } from "../src/domain/analytics.ts"
import { approveInternally, requestReview } from "../src/domain/approval.ts"
import { createPost } from "../src/domain/posts.ts"
import { monthLabel } from "../src/domain/reports.ts"
import { captureResults } from "../src/domain/reportSnapshot.ts"
import { agency } from "./lifecycleSandbox.mjs"

async function schedulePair({ call, workspaceId, root }) {
  const connections = "connections?workspaceId=" + workspaceId

  for (const platform of ["facebook", "linkedin"]) {
    await call(connections, "POST", { action: "connect", platform })
  }

  const { document, revision } = (await call("organization")).data
  const draft = createPost("Text", workspaceId, "Open studio", "Come in on Saturday.")
  draft.channels = ["Facebook", "LinkedIn"]
  const post = approveInternally(document, requestReview(document, draft, new Date()), new Date())
  const due = Math.ceil((Date.now() + 15000) / 60000) * 60000
  post.date = new Date(due).toISOString().slice(0, 16)
  post.status = "Scheduled"
  await call(
    root,
    "PATCH",
    {
      preferences: { [workspaceId + "Scheduling time zone"]: "UTC" },
      posts: { prepend: [post] }
    },
    { "If-Match": '"' + revision + '"' }
  )

  return { post, due }
}

await test("a confirmed channel accepts engagement during a partial failure and concurrent retries never duplicate delivery", async () => {
  const owner = await agency()
  const other = await agency()
  const { call, root, workspaceId } = owner
  const { post, due } = await schedulePair(owner)
  const deliveries = async () => (await call("local/deliveries?post=" + post.id)).data.deliveries
  const pending = await deliveries()
  const good = pending.find((d) => d.platform === "Facebook")
  const bad = pending.find((d) => d.platform === "LinkedIn")
  assert.ok(good && bad)
  const fault = "local/deliveries/" + bad.id + "/faults"
  await other.call(fault, "POST", { outcome: "reject" }, {}, 409)
  await call(fault, "POST", { outcome: "reject" }, {}, 201)
  await call(fault, "POST", { outcome: "timeout" }, {}, 409)
  const read = async () => (await call("organization")).data.document
  const run = () => call("local/delivery-runs", "POST")

  const until = async (check) =>
    expect
      .poll(
        async () => {
          await run()

          return check(await read())
        },
        { timeout: 25000 }
      )
      .toBe(true)

  await delay(Math.max(0, due - Date.now()))
  await until(
    ({ posts: [p] }) => p.delivery?.Facebook?.status === "Published" && p.delivery.LinkedIn?.status === "Failed"
  )
  const successful = (await deliveries()).find((d) => d.id === good.id)
  assert.ok(successful.platformPostId)
  const observedAt = new Date().toISOString()

  const event = {
    topic: "metrics",
    workspaceId,
    accountId: good.accountId,
    post: post.id,
    channel: "Facebook",
    observedAt,
    dailyReach: { [post.date.slice(0, 10)]: 150 },
    clicks: 8,
    engagements: 24,
    followers: 31
  }

  await other.call("local/events", "POST", event, {}, 422)
  await call("local/events", "POST", { ...event, accountId: bad.accountId, channel: "LinkedIn" }, {}, 422)
  const measure = () => call("local/events", "POST", event, {}, 202)
  assert.deepEqual((await measure()).data, (await measure()).data)
  await call("local/events", "POST", { ...event, clicks: 1 }, {}, 409)

  const comment = {
    id: good.accountId + ":" + successful.platformPostId + ":question",
    createdTime: observedAt,
    from: { name: "Casey" },
    platform: "facebook",
    message: "Is the studio accessible?"
  }

  const incoming = { workspaceId, accountId: good.accountId, post: post.id, comments: [comment] }
  await other.call("local/inbox", "POST", incoming, {}, 422)
  await call("local/inbox", "POST", incoming, {}, 202)
  await call("local/inbox", "POST", incoming, {}, 202)
  await until((w) => w.metrics.length === 1 && w.conversations.length === 1)
  const partial = await read()
  assert.equal(partial.conversations[0].body, comment.message)
  assert.equal(partial.metrics[0].reach, 150)
  assert.deepEqual(coverage(partial, partial.metrics), { eligible: 1, covered: 1 })
  const snapshot = captureResults(partial, workspaceId, monthLabel(new Date(post.date)), observedAt)
  assert.equal(snapshot.topPosts[0].reach, 150)
  assert.equal(snapshot.delivery.published, 0)
  assert.equal(snapshot.delivery.rows.find((r) => r.name === "Facebook").published, 1)

  const [rejection] = partial.posts[0].delivery.LinkedIn.rejected
  const attempts = root + "/deliveries/" + rejection.id + "/attempts"
  const headers = { "Idempotency-Key": crypto.randomUUID(), "If-Match": '"' + rejection.attempt + '"' }
  await other.call(other.root + "/deliveries/" + rejection.id + "/attempts", "POST", undefined, headers, 404)
  const retry = () => call(attempts, "POST", undefined, headers, 201)
  const [one, two] = await Promise.all([retry(), retry()])
  assert.equal(one.data.id, two.data.id)
  await until((w) => w.posts[0].status === "Published")
  assert.equal((await retry()).data.id, one.data.id)
  await run()
  assert.equal((await call(attempts)).data.items.length, 2)
  assert.equal((await call(root + "/deliveries/" + good.id + "/attempts")).data.items.length, 1)
  assert.deepEqual(
    (await deliveries()).find((d) => d.id === good.id),
    successful
  )
  const final = await read()
  assert.deepEqual(coverage(final, final.metrics), { eligible: 2, covered: 1 })
  assert.equal(final.conversations.length, 1)
  assert.deepEqual(final.metrics, partial.metrics)
  const isolated = (await other.call("organization")).data.document
  assert.deepEqual([isolated.metrics, isolated.conversations, isolated.posts], [[], [], []])
})
