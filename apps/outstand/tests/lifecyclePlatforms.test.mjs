import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { expect, request } from "@playwright/test"
import { scopeHeaders } from "../src/adapters/scope.ts"
import { queueReply } from "../src/application/conversations.ts"
import { destinations } from "../src/application/deliveryPolicy.ts"
import { configureDelivery, createReport } from "../src/application/reportDrafts.ts"
import { deliverySchedules, recurringDrafts } from "../src/application/reportRecurrence.ts"
import { resourceChanges } from "../src/application/resourceChanges.ts"
import { resourcePatch } from "../src/application/resourcePatch.ts"
import { savePost } from "../src/application/savePost.ts"
import { approveInternally } from "../src/domain/approval.ts"
import { createPost, newWorkspace, updatePost } from "../src/domain/posts.ts"
import { monthLabel, previousMonthLabel } from "../src/domain/reports.ts"
import { measures } from "../src/domain/reportSettings.ts"
import { agency } from "./lifecycleSandbox.mjs"
import { sandbox } from "./view.mjs"

const key = () => ({ "Idempotency-Key": crypto.randomUUID() })

async function studio() {
  const { call, root, workspaceId } = await agency()
  const read = async () => (await call("organization")).data
  const records = async () => (await read()).document
  const deliveries = async (post) => (await call("local/deliveries?post=" + post.id)).data.deliveries
  const postFor = async (id) => (await records()).posts.find((p) => p.id === id)

  async function edit(change, status = 200) {
    const { document, revision } = await read()
    const next = structuredClone(document)
    const value = change(next)
    const patch = resourcePatch({ since: revision, changes: resourceChanges(document, next, false) })
    await call(root + patch.suffix, "PATCH", patch.body, patch.headers, status)

    return value
  }

  async function connect(client, platforms) {
    const path = "connections?workspaceId=" + client

    for (const platform of platforms) {
      const shop = platform === "shopify" ? "cedar-preview.myshopify.com" : undefined
      await call(path, "POST", { action: "connect", platform, shop })
    }

    const accounts = (await call(path)).data.accounts
    assert.equal(accounts.length, platforms.length)
    assert.ok(accounts.every((a) => a.workspaceId === client && a.state === "Connected"))

    return accounts
  }

  async function publish(post, accounts) {
    const targets = await destinations(post, accounts)
    assert.equal(targets.length, post.channels.length)
    const publication = await call(root + "/publications", "POST", { postId: post.id, targets }, key(), 201)
    assert.equal(publication.data.deliveries.length, targets.length)

    return publication.data
  }

  function processUntil(readState, expected, due = 0) {
    return expect
      .poll(
        async () => {
          if (Date.now() >= due) {
            await call("local/delivery-runs", "POST")
          }

          return readState()
        },
        { timeout: 60000, intervals: [Math.max(500, due - Date.now()), 1000, 2000] }
      )
      .toEqual(expected)
  }

  return { call, root, workspaceId, read, records, deliveries, postFor, edit, connect, publish, processUntil }
}

async function upload({ call, edit }, workspaceId) {
  const bytes = await readFile(new URL("../public/art/BmQtU.jpg", import.meta.url))
  const { data } = await call("media?workspaceId=" + workspaceId, "POST", bytes, { "Content-Type": "image/jpeg" })

  const media = {
    id: crypto.randomUUID(),
    workspaceId,
    name: "Opening day",
    src: data.src,
    alt: "A cup of coffee by the window",
    pinned: false
  }

  await edit((w) => w.media.push(media))

  return media
}

function submit(w, draft) {
  const review = savePost(w, { ...draft, status: "In review" }, false)

  return Object.assign(review, approveInternally(w, review, new Date()))
}

async function guestReview(t, app, post) {
  const { call } = app
  const { revision } = await app.read()

  const { data } = await call("guest-links", "POST", {
    action: "invite",
    workspaceId: post.workspaceId,
    email: "client@example.test",
    posts: [post.id],
    revision
  })

  const url = new URL(data.url)
  assert.equal(url.origin, sandbox)
  const token = url.hash.slice(1)
  const { messages } = (await call("local/mail")).data
  const code = messages.find((m) => m.id === "code-" + token.split(".")[0]).content
  const guest = await request.newContext({ baseURL: sandbox, extraHTTPHeaders: { Origin: sandbox } })
  t.after(() => guest.dispose())
  const verify = await guest.post("/api/guest/verify", { data: { token, code } })
  assert.equal(verify.status(), 200)
  const view = await (await guest.get("/api/guest/workspace")).json()
  assert.deepEqual(
    view.document.posts.map((p) => p.id),
    [post.id]
  )
  assert.deepEqual(
    view.document.workspaces.map((w) => w.id),
    [post.workspaceId]
  )

  return async (action, channels, text = "", status = 200) => {
    const result = await guest.post("/api/guest/review-decisions", {
      headers: scopeHeaders(view.session),
      data: { revision: view.revision, post: post.id, action, channels, text }
    })

    assert.equal(result.status(), status)
  }
}

async function revise(t, app, photo, accounts) {
  const draft = createPost("Social", app.workspaceId, "Open house", "Join us this Saturday.")
  draft.channels = ["Instagram", "Google Business"]
  draft.accountIds = accounts.map((a) => a.id)
  draft.clientReview = draft.channels
  draft.asset = photo.id
  draft.alt = photo.alt
  draft.variants = {
    "Google Business": "Visit us this Saturday at 10.",
    firstComment: "Find us beside the park.",
    link: "https://shop.example.test/open-house"
  }
  const submitted = await app.edit((w) => submit(w, draft))
  const review = await guestReview(t, app, submitted)
  await review("changes", ["Instagram"], "Include the start time.")
  const returned = await app.postFor(draft.id)
  assert.equal(returned.status, "Changes requested")
  assert.equal(returned.delivery.Instagram.detail, "Include the start time.")
  assert.deepEqual(await app.deliveries(returned), [])
  const amended = await app.edit((w) => submit(w, { ...returned, body: "Join us this Saturday at 10." }))
  assert.notEqual(submitted.reviewRound, amended.reviewRound)
  assert.equal(amended.revision, submitted.revision + 1)
  const next = await guestReview(t, app, amended)
  await next("approve", draft.channels)
  const approved = await app.postFor(draft.id)
  assert.equal(approved.status, "Approved")
  assert.deepEqual(approved.clientReview, [])
  assert.deepEqual(approved.approvals.at(-1).channels, draft.channels)

  return approved
}

async function partialDelivery(app, approved) {
  const { call, root, postFor, deliveries, processUntil } = app
  const date = new Date(Date.now() + 12000).toISOString()
  await app.edit((w) => updatePost(w, { ...approved, date, status: "Scheduled" }))
  const pending = await deliveries(approved)
  assert.equal(pending.length, 2)
  const google = pending.find((d) => d.platform === "Google Business")
  assert.equal(google.state, "pending")
  await call("local/deliveries/" + google.id + "/faults", "POST", { outcome: "reject" }, {}, 201)
  await processUntil(
    async () => {
      const { delivery } = await postFor(approved.id)

      return [delivery?.Instagram?.status, delivery?.["Google Business"]?.status]
    },
    ["Published", "Failed"],
    Date.parse(date)
  )
  const partial = await deliveries(approved)
  const instagram = partial.find((d) => d.platform === "Instagram")
  assert.equal(partial.find((d) => d.id === google.id).request, null)
  assert.equal(instagram.request.body.content, approved.body)
  assert.equal(instagram.request.body.platforms[0].platformOptions.firstComment, approved.variants.firstComment)
  assert.equal(instagram.request.body.mediaItems[0].altText, approved.alt)
  assert.ok(instagram.platformPostId)

  const retry = root + "/deliveries/" + google.id + "/attempts"
  const failed = (await postFor(approved.id)).delivery["Google Business"].rejected[0]
  assert.equal(failed.accountId, google.accountId)
  const headers = { ...key(), "If-Match": '"' + failed.attempt + '"' }
  const attempt = await call(retry, "POST", undefined, headers, 201)
  await processUntil(async () => (await postFor(approved.id)).status, "Published")
  assert.deepEqual((await call(retry, "POST", undefined, headers, 201)).data, attempt.data)
  await call(retry, "POST", undefined, key(), 409)
  const completed = await deliveries(approved)
  assert.equal(completed.length, 2)
  assert.deepEqual(
    completed.find((d) => d.id === instagram.id),
    instagram
  )
  const recovered = completed.find((d) => d.id === google.id)
  assert.equal(recovered.state, "published")
  assert.equal(recovered.request.body.content, approved.variants["Google Business"])
  assert.equal(recovered.request.body.mediaItems[0].altText, approved.alt)
  assert.deepEqual(recovered.request.body.platforms[0].platformOptions, {
    callToAction: { type: "LEARN_MORE", url: approved.variants.link }
  })
  const attempts = async (id) => (await call(root + "/deliveries/" + id + "/attempts")).data.items
  assert.equal((await attempts(instagram.id)).length, 1)
  assert.equal((await attempts(google.id)).length, 2)

  return instagram
}

async function respond(app, post, instagram) {
  const { workspaceId, call, records, processUntil } = app
  const message = "Are children welcome?"
  const accountId = instagram.accountId

  const comment = {
    id: accountId + ":" + instagram.platformPostId + ":question",
    from: { name: "Sam" },
    platform: "instagram",
    message,
    createdTime: new Date().toISOString()
  }

  const input = { accountId, workspaceId, post: post.id, comments: [comment] }
  assert.equal((await call("local/inbox", "POST", input, {}, 202)).data.accepted, 1)
  assert.equal((await call("local/inbox", "POST", input, {}, 202)).data.accepted, 0)
  await processUntil(async () => (await records()).conversations.map((c) => c.body), [message])
  const [thread] = (await records()).conversations
  assert.equal(thread.post, post.id)
  assert.equal(thread.accountId, accountId)
  await app.edit((w) => assert.ok(queueReply(w, thread.id, "Yes, everyone is welcome.", true)))
  await processUntil(async () => (await records()).conversations[0].state, "Done")
  assert.deepEqual(
    (await call("local/replies")).data.receipts.map((r) => r.thread),
    [thread.id]
  )
}

await test("client requests a revision before Instagram and Google Business publish, then one rejected account retries", async (t) => {
  const app = await studio()
  const accounts = await app.connect(app.workspaceId, ["instagram", "googlebusiness"])
  const photo = await upload(app, app.workspaceId)
  const approved = await revise(t, app, photo, accounts)
  const instagram = await partialDelivery(app, approved)
  await respond(app, approved, instagram)
  const post = await app.postFor(approved.id)
  await measure(
    app,
    post,
    accounts.find((a) => a.platform === "Instagram"),
    168
  )
  const snapshot = await monthlyReport(app, post)
  assert.equal(snapshot.reach, 168)
  assert.deepEqual(
    snapshot.channels.map((c) => c.name),
    ["Instagram"]
  )
  assert.deepEqual(
    snapshot.delivery.rows.map((row) => row.published),
    [1, 1]
  )
})

await test("separate WordPress and Shopify sites publish their approved articles and reject another blog", async () => {
  const app = await studio()
  const { workspaceId, call, edit, publish, postFor, processUntil } = app
  const sites = await app.connect(workspaceId, ["wordpress", "shopify"])
  const blogs = []

  for (const site of sites) {
    const { data } = await call("connections?workspaceId=" + workspaceId, "POST", { action: "blogs", account: site.id })
    assert.equal(data.blogs.length, 1)
    const [blog] = data.blogs
    assert.equal(blog.accountId, site.id)
    blogs.push(blog)

    const draft = createPost(
      "Article",
      workspaceId,
      site.platform + " guide",
      "## Saturday\n\nJoin **our team** at ten."
    )

    draft.channels = [site.platform]
    draft.variants = {
      accountId: site.id,
      blogId: blog.id,
      slug: "saturday",
      tags: "schedule, events",
      ...(site.platform === "WordPress" ? { authorId: "21" } : { author: "Lee", seoTitle: "Saturday guide" })
    }
    const article = await edit((w) => submit(w, draft))
    await publish(article, [site])
    await processUntil(async () => (await postFor(article.id)).status, "Published")
    const [delivery] = await app.deliveries(article)
    assert.equal(delivery.request.path, "blogs/" + blog.id + "/articles")
    const { body } = delivery.request
    assert.equal(body.author, site.platform === "WordPress" ? "21" : "Lee")
    assert.equal(body.seo?.title, site.platform === "WordPress" ? undefined : "Saturday guide")
    assert.equal(body.image, undefined)
    assert.deepEqual(body.tags, ["schedule", "events"])
    assert.equal(body.bodyHtml, "<h2>Saturday</h2>\n<p>Join <strong>our team</strong> at ten.</p>")
    assert.equal((await postFor(article.id)).variants.link, delivery.url)
  }

  assert.notEqual(blogs[0].id, blogs[1].id)
  const swapped = createPost("Article", workspaceId, "Other site", "This must stay private.")
  swapped.channels = [sites[0].platform]
  swapped.variants = { accountId: sites[0].id, blogId: blogs[1].id }
  const invalid = await edit((w) => submit(w, swapped))
  await publish(invalid, [sites[0]])
  await processUntil(async () => (await app.deliveries(invalid))[0].state, "failed")
  const [failure] = await app.deliveries(invalid)
  assert.equal(failure.url, null)
  assert.equal(failure.remoteId, null)
})

async function measure(app, post, account, reach) {
  const data = {
    topic: "metrics",
    workspaceId: post.workspaceId,
    post: post.id,
    accountId: account.id,
    channel: account.platform,
    dailyReach: { [post.date.slice(0, 10)]: reach },
    engagements: 3,
    followers: 11,
    clicks: 2,
    observedAt: new Date().toISOString()
  }

  await app.call("local/events", "POST", data, {}, 202)
  await app.processUntil(
    async () => (await app.records()).metrics.find((m) => m.post === post.id && m.channel === account.platform)?.reach,
    reach
  )
}

function newReport(w, workspaceId, period) {
  const options = {
    layout: "Visual",
    goal: "Clicks",
    target: "",
    sections: measures,
    boost: false,
    deliveryNotes: true
  }

  assert.ok(
    createReport(
      w,
      { workspaceId, title: period + " highlights", period, options, parts: { channels: true, topPosts: true } },
      new Date()
    )
  )

  return w.reports[0]
}

async function monthlyReport(app, post) {
  const period = monthLabel(new Date(post.date))
  const report = await app.edit((w) => newReport(w, post.workspaceId, period))
  const recorded = (await app.records()).reports.find((r) => r.id === report.id)
  assert.equal(recorded.workspaceId, post.workspaceId)
  assert.equal(recorded.snapshot.delivery.published, 1)
  assert.deepEqual(
    recorded.snapshot.topPosts.map((p) => p.title),
    [post.title]
  )

  return recorded.snapshot
}

await test("Facebook and LinkedIn posts, media and recurring report results stay in the intended client", async () => {
  const app = await studio()
  const other = newWorkspace("A second client")
  await app.edit((w) => w.workspaces.push(other))

  const clients = [
    { id: app.workspaceId, platform: "facebook", title: "Community workshop", reach: 43 },
    { id: other.id, platform: "linkedin", title: "Team opening", reach: 87 }
  ]

  for (const client of clients) {
    const [account] = await app.connect(client.id, [client.platform])
    const media = await upload(app, client.id)
    const draft = createPost("Text", client.id, client.title, "Meet us on Saturday.")
    draft.channels = [account.platform]
    draft.variants["firstComment-" + account.platform] = "Details for " + client.title
    const post = await app.edit((w) => submit(w, draft))
    await app.publish(post, [account])
    await app.processUntil(async () => (await app.postFor(post.id)).status, "Published")
    const [delivery] = await app.deliveries(post)
    assert.equal(delivery.request.body.mediaItems, undefined)
    assert.equal(delivery.request.body.platforms[0].platformOptions.firstComment, "Details for " + client.title)
    assert.equal(delivery.request.body.platforms[0].accountId, account.id)
    client.post = await app.postFor(post.id)
    client.media = media
    client.account = account
    await measure(app, client.post, account, client.reach)
  }

  const [one, two] = clients
  assert.notEqual(one.media.src, two.media.src)
  const foreign = createPost("Social", one.id, "Unrelated asset", "Unrelated account.")
  foreign.channels = ["Facebook"]
  foreign.asset = two.media.id
  await app.edit((w) => w.posts.push(foreign), 400)
  await app.call(
    "local/events",
    "POST",
    {
      topic: "metrics",
      workspaceId: two.id,
      post: one.post.id,
      accountId: two.account.id,
      channel: "LinkedIn",
      dailyReach: { [one.post.date.slice(0, 10)]: 1000 },
      observedAt: new Date().toISOString(),
      engagements: 3,
      followers: 1,
      clicks: 0
    },
    {},
    422
  )

  for (const client of clients) {
    const when = new Date(client.post.date)
    const period = monthLabel(when)

    const template = await app.edit((w) => {
      const report = newReport(w, client.id, previousMonthLabel(period))
      assert.ok(
        configureDelivery(w, report.id, {
          recipient: client.platform + "@example.test",
          repeat: true,
          review: true,
          schedule: deliverySchedules[0],
          date: "",
          pdf: true
        })
      )

      return report
    })

    const nextMonth = new Date(when.getFullYear(), when.getMonth() + 1, 7)
    const reports = recurringDrafts(await app.records(), nextMonth)
    const generated = reports.reports.filter((r) => r.sourceReport === template.id)
    assert.equal(generated.length, 1)
    const [copy] = generated
    assert.equal(copy.period, period)
    assert.equal(copy.workspaceId, client.id)
    assert.equal(copy.recipient, template.recipient)
    assert.equal(copy.snapshot.reach, client.reach)
    assert.equal(copy.snapshot.delivery.published, 1)
    assert.deepEqual(
      copy.snapshot.topPosts.map((p) => p.title),
      [client.title]
    )
    assert.deepEqual(recurringDrafts(reports, nextMonth), reports)
  }
})
