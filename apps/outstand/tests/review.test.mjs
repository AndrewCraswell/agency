import assert from "node:assert/strict"
import { test } from "node:test"
import { activityTargets } from "../src/adapters/activityTargets.ts"
import { csv } from "../src/adapters/csv.ts"
import { scopeKey } from "../src/adapters/scope.ts"
import { trackChanges, dueReminders } from "../src/application/recordActivity.ts"
import { resourceChanges } from "../src/application/resourceChanges.ts"
import { resourcePatch } from "../src/application/resourcePatch.ts"
import { digest } from "../src/domain/activity.ts"
import {
  approveInternally,
  requestReview,
  retainedVotes,
  nextReminder,
  reviewChangeError,
  reviewChannels
} from "../src/domain/approval.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost } from "../src/domain/posts.ts"

const origin = "http://127.0.0.1:4137"

await test("approval rules distinguish accounts on the same platform and normalize labels", () => {
  const w = emptyOrganization("Owner")
  const post = createPost("Text", "shop", "News", "A new opening")
  w.accounts = ["main", "other"].map((id) => ({ id, workspaceId: "shop", platform: "LinkedIn" }))
  w.preferences["shopApplies to"] = "Selected accounts"
  w.preferences["shopapprovalAccount-main"] = "yes"
  post.accountIds = ["other"]
  assert.deepEqual(reviewChannels(w, post), [])
  post.accountIds.push("main")
  assert.deepEqual(reviewChannels(w, post), ["LinkedIn"])
  w.preferences["shopApplies to"] = "Selected labels"
  w.preferences.shopapprovalLabels = "Events, Product launch"
  assert.deepEqual(reviewChannels(w, post), [])
  post.labels = ["PRODUCT LAUNCH"]
  assert.deepEqual(reviewChannels(w, post), ["LinkedIn", "X"])
})

await test("admin exceptions require an audit reason and expire when a new review starts", () => {
  const w = emptyOrganization("Owner")
  const post = createPost("Text", "shop", "News", "An opening")
  const now = new Date("2035-10-25T09:00:00Z")
  w.preferences["shopApproval workflow"] = "In order"

  const next = requestReview(
    w,
    { ...post, skipInternalReview: true, clientReview: ["X"], reviewException: "Time-sensitive launch" },
    now
  )

  assert.equal(next.status, "Approved")
  assert.deepEqual(next.clientReview, ["X"])
  assert.equal(reviewChangeError(w, post, next, now.getTime(), { access: "Admin" }), "")
  assert.match(
    reviewChangeError(w, post, { ...next, reviewException: undefined }, now.getTime(), { access: "Admin" }),
    /admin/
  )
  assert.match(reviewChangeError(w, post, next, now.getTime(), { access: "Editor" }), /internal review/)
  assert.match(
    reviewChangeError(w, post, { ...next, status: "In review", skipInternalReview: undefined }, now.getTime(), {
      access: "Editor"
    }),
    /admin/
  )
  assert.match(reviewChangeError(w, next, { ...next, clientReview: [] }, now.getTime()), /new review/)
  const after = { ...w, posts: [next] }
  trackChanges({ ...w, posts: [post] }, after, "Sam", now, activityTargets)
  assert.ok(
    after.audit.some(
      (item) =>
        item.actor === "Sam" &&
        item.detail.includes("skipped internal review") &&
        item.detail.includes("Time-sensitive launch")
    )
  )
  assert.ok(
    after.audit.some(
      (item) => item.detail.includes("LinkedIn, X to X") && item.detail.includes("Time-sensitive launch")
    )
  )
  const resubmitted = requestReview(w, next, now, true)
  assert.equal(resubmitted.status, "In review")
  assert.deepEqual(resubmitted.clientReview, ["LinkedIn", "X"])
  assert.equal(resubmitted.reviewException, undefined)
})

await test("a deadline must be in the future and before automatic scheduling in the workspace time zone", () => {
  const w = emptyOrganization("Owner")
  const post = createPost("Text", "shop", "News", "An opening")
  const now = Date.parse("2035-07-10T10:00:00Z")
  w.preferences["shopScheduling time zone"] = "America/New_York"
  post.date = "2035-07-10T09:30"
  post.scheduleAfterApproval = true
  const check = (reviewBy) => reviewChangeError(w, post, { ...post, reviewBy }, now)
  assert.match(check("2035-07-10T10:00:00Z"), /future/)
  assert.match(check("2035-07-10T13:30:00Z"), /before/)
  assert.equal(check("2035-07-10T13:29:00Z"), "")
})

function browser() {
  let baseline

  let cookie = "",
    scope = ""

  return async (path, payload, method = payload ? "POST" : "GET") => {
    const options = {
      method,
      headers: {
        "Content-Type": "application/json",
        cookie,
        origin,
        "X-Outstand-Scope": scope,
        "X-Outstand-Local": "simulate"
      }
    }

    if (method === "PATCH") {
      const patch = payload.document?.workspaces
        ? resourcePatch({
            since: payload.revision,
            changes: resourceChanges(baseline.document, payload.document, baseline.demo)
          })
        : { suffix: "", body: payload, headers: {} }

      path = "organizations/" + (baseline.session?.organizationId ?? "sample") + patch.suffix
      options.headers["If-Match"] = patch.headers["If-Match"] ?? ""
      options.body = JSON.stringify(patch.body)
    } else if (payload) {
      options.body = JSON.stringify(payload)
    }

    const response = await fetch(origin + "/api/" + path, options)

    if (path === "organization" && method === "GET" && response.ok) {
      baseline = await response.clone().json()
    }

    const next = response.headers.getSetCookie()[0]

    if (next) {
      cookie = next.split(";")[0]
    }

    if (path === "guest/workspace" && response.ok) {
      scope = scopeKey((await response.clone().json()).session)
    }

    return response
  }
}

async function example() {
  const agencyRequest = browser()
  const { document: w, revision } = await (await agencyRequest("organization")).json()
  const workspaceId = w.workspaces[0].id
  const posts = w.posts.filter((p) => p.workspaceId === workspaceId && p.clientReview?.length).slice(0, 2)

  for (const post of posts) {
    post.date = "2035-07-02T12:30"
    post.scheduleAfterApproval = true
    Object.assign(post, approveInternally(w, requestReview(w, post, new Date()), new Date()))
  }

  const stored = await agencyRequest("organization", { document: w, revision }, "PATCH")
  assert.equal(stored.status, 200)

  async function invite(email) {
    const { revision } = await (await agencyRequest("organization")).json()

    const created = await agencyRequest("guest-links", {
      action: "invite",
      workspaceId,
      email,
      posts: posts.map((p) => p.id),
      revision
    })

    assert.equal(created.status, 200)
    const invitation = await created.json()
    assert.equal("code" in invitation, false)
    const { url } = invitation
    const { messages } = await (await agencyRequest("local/mail")).json()
    const code = messages.find((m) => m.id === "code-" + new URL(url).hash.slice(1).split(".")[0]).content
    assert.match(code, /^\d{6}$/)
    assert.equal(
      messages.some((m) => m.topic === "review" && m.recipient === email && m.content === url),
      true
    )

    return { token: new URL(url).hash.slice(1), code }
  }

  return { agencyRequest, invite, workspaceId, posts, w }
}

await test("failed local invitations stay inactive until retry delivers one usable code for the original link", async () => {
  const { agencyRequest, workspaceId, posts } = await example()
  const { revision } = await (await agencyRequest("organization")).json()

  const invite = {
    action: "invite",
    workspaceId,
    email: "jordan@example.com",
    posts: [posts[0].id],
    revision,
    simulateFailure: true
  }

  const result = await agencyRequest("guest-links", invite)
  assert.deepEqual(await result.json(), { deliveryFailed: true })
  const list = async () => (await (await agencyRequest("guest-links", { action: "list", workspaceId })).json()).links
  const [link] = await list()
  assert.equal(link.deliveryFailed, true)
  const guest = browser()
  const token = new URL(link.url).hash.slice(1)
  assert.equal((await guest("guest/verify", { token })).status, 410)

  const inbox = async () =>
    (await (await agencyRequest("local/mail")).json()).messages.filter((item) => item.id.endsWith(link.id))

  assert.deepEqual(await inbox(), [])
  assert.equal((await agencyRequest("guest-links", { action: "renew", workspaceId, id: link.id })).status, 200)
  assert.deepEqual(
    (await list()).map((item) => [item.id, item.deliveryFailed]),
    [[link.id, false]]
  )
  const delivered = await inbox()
  assert.equal(delivered.length, 2)
  const code = delivered.find((item) => item.topic === "verification").content
  assert.equal((await guest("guest/verify", { token, code })).status, 200)
})

await test("member-only review blocks a new guest link and renewing the previous round", async () => {
  const { agencyRequest, workspaceId, posts, invite } = await example()
  const email = "jordan@example.com"
  const { token } = await invite(email)
  const state = await (await agencyRequest("organization")).json()
  const post = state.document.posts.find((item) => item.id === posts[0].id)
  const review = requestReview(state.document, { ...post, reviewMembersOnly: true }, new Date())
  Object.assign(post, approveInternally(state.document, review, new Date()))
  const second = state.document.posts.find((item) => item.id === posts[1].id)
  second.status = "Changes requested"
  assert.equal((await agencyRequest("organization", state, "PATCH")).status, 200)
  const { revision } = await (await agencyRequest("organization")).json()

  const denied = await agencyRequest("guest-links", {
    action: "invite",
    workspaceId,
    email,
    posts: [post.id],
    revision
  })

  assert.equal(denied.status, 400)
  assert.match((await denied.json()).error, /members/)
  const renew = await agencyRequest("guest-links", { action: "renew", workspaceId, id: token.split(".")[0] })
  assert.equal(renew.status, 400)
})

await test("guest decisions are channel-specific, revision-bound, atomic and subject to two distinct reviewers", async () => {
  const { agencyRequest, workspaceId, posts, invite } = await example()
  const guest = browser()
  const access = await invite("jordan@example.com")
  const [p, q] = posts
  assert.equal((await guest("guest/workspace")).status, 410)
  assert.equal(
    (await guest("guest/verify", { ...access, code: access.code === "123456" ? "000000" : "123456" })).status,
    403
  )
  assert.equal((await guest("guest/verify", access)).status, 200)
  const open = { token: access.token }
  const returning = await (await guest("guest/verify", open)).json()
  assert.equal(returning.resume, true)
  assert.equal(returning.session, undefined)
  assert.equal(returning.verified, undefined)
  const otherBrowser = await (await browser()("guest/verify", open)).json()
  assert.equal(otherBrowser.resume, false)
  assert.equal(otherBrowser.codeExpires, 0)
  assert.equal((await guest("guest/verify", access)).status, 403)
  const { document: w, revision } = await (await guest("guest/workspace")).json()
  assert.equal(w.posts.length, 2)
  assert.equal(w.audit, undefined)
  assert.equal(w.reports.length, 0)
  assert.equal(
    w.posts[0].comments.some((c) => c.private),
    false
  )
  assert.equal(w.posts[0].labels, undefined)
  assert.equal(w.posts[0].variants.X, undefined)
  const decision = { post: p.id, revision, action: "approve", text: "", channels: ["Instagram"] }
  assert.equal(
    (
      await guest("guest/review-decisions", {
        ...decision,
        batch: [
          { post: p.id, channels: ["Instagram"] },
          { post: q.id, channels: ["Instagram"] }
        ]
      })
    ).status,
    403
  )
  assert.equal((await guest("guest/review-decisions", { ...decision, channels: ["X"] })).status, 403)
  const first = await guest("guest/review-decisions", decision)
  assert.equal(first.status, 200)
  const result = await first.json()
  assert.deepEqual(result.document.posts[0].clientReview, ["Facebook"])
  assert.equal((await guest("guest/review-decisions", decision)).status, 409)
  assert.equal((await guest("guest/review-decisions", { ...decision, revision: result.revision })).status, 403)
  const batch = posts.map((p) => ({ post: p.id, channels: p.clientReview }))

  const second = await guest("guest/review-decisions", {
    ...decision,
    revision: result.revision,
    batch: [{ post: p.id, channels: ["Facebook"] }, batch[1]]
  })

  assert.equal(second.status, 200)
  const another = browser()
  assert.equal((await another("guest/verify", await invite("alex@example.com"))).status, 200)
  const next = await (await another("guest/workspace")).json()
  assert.equal(next.document.posts[0].status, "Approved")
  assert.equal((await another("guest/review-decisions", { ...decision, revision: next.revision, batch })).status, 200)
  const saved = await (await agencyRequest("organization")).json()
  assert.equal(saved.document.posts.find((v) => v.id === p.id).status, "Scheduled")
  assert.ok(saved.document.audit.some((e) => e.actor === "alex" && e.post === p.id))
  assert.ok(saved.document.alerts.some((e) => e.post === p.id))
  const id = access.token.split(".")[0]
  assert.equal((await agencyRequest("guest-links", { action: "revoke", id, workspaceId })).status, 200)
  assert.equal((await guest("guest/workspace")).status, 410)
  const audit = (await (await agencyRequest("organization")).json()).document.audit
  assert.equal(audit[0].detail, "revoked a guest review link")
  assert.equal(audit.filter((e) => e.detail === "created a guest review link").length, 2)
})

await test("requested edits and renewed codes never grant access to a replacement version", async () => {
  const { agencyRequest, invite, workspaceId, posts } = await example()
  const guest = browser()
  const access = await invite("jordan@example.com")
  const id = access.token.split(".")[0]
  const renewed = await (await agencyRequest("guest-links", { action: "renew", id, workspaceId })).json()
  assert.equal("code" in renewed, false)
  const { messages } = await (await agencyRequest("local/mail")).json()
  const code = messages.find((m) => m.id === "code-" + id).content
  assert.equal((await guest("guest/verify", { token: access.token, code })).status, 200)
  const { revision } = await (await guest("guest/workspace")).json()
  const p = posts[0]

  const response = await guest("guest/review-decisions", {
    action: "changes",
    post: p.id,
    channels: ["Instagram"],
    revision,
    text: "Mention the new hours"
  })

  assert.equal(response.status, 200)
  const saved = await (await agencyRequest("organization")).json()
  const item = saved.document.posts.find((t) => t.id === p.id)
  assert.equal(item.status, "Changes requested")
  assert.ok(item.comments.at(-1).text.startsWith("Instagram"))
  item.revision++
  item.body = "A replacement"
  Object.assign(item, approveInternally(saved.document, requestReview(saved.document, item, new Date()), new Date()))
  assert.equal((await agencyRequest("organization", saved, "PATCH")).status, 200)
  assert.equal(
    (await (await guest("guest/workspace")).json()).document.posts.some((t) => t.id === item.id),
    false
  )
})

await test("reminders, retained approvals, delivery preferences, and spreadsheet-safe CSV use the recorded facts", async () => {
  const { w, workspaceId, posts } = await example()
  const p = posts[0]
  const earlier = structuredClone(w)
  const due = nextReminder(p, w)
  assert.ok(dueReminders(w, new Date(due)).includes(p))
  w.preferences[workspaceId + "Remind after"] = "Never"
  assert.equal(nextReminder(p, w), undefined)
  p.approvals = [
    {
      role: "Reviewer",
      name: "Jordan",
      reviewer: "jordan@example.com",
      channels: p.clientReview,
      round: p.reviewRound,
      revision: p.revision
    }
  ]

  const edited = requestReview(
    w,
    {
      ...p,
      revision: p.revision + 1,
      variants: { ...p.variants, Instagram: "new caption" }
    },
    new Date("2026-06-15T09:00:00Z")
  )

  assert.deepEqual(retainedVotes(w, p, edited), [])
  w.preferences[workspaceId + "When someone requests changes"] = "Keep previous approvals"
  assert.deepEqual(retainedVotes(w, p, edited)[0].channels, ["Facebook"])
  w.preferences["notify-" + workspaceId + "Changes and approvalsIn app"] = "no"
  const recorded = new Date("2026-06-15T09:00:00Z")
  trackChanges(earlier, w, "Jordan", recorded, activityTargets)
  assert.equal(w.alerts.length, earlier.alerts.length)
  assert.ok(digest(w, workspaceId, recorded).some((e) => e.actor === "Jordan"))
  assert.equal(
    digest(w, workspaceId, new Date("2026-06-23T09:00:00Z")).some((e) => e.actor === "Jordan"),
    false
  )
  w.preferences.digest = "Off"
  assert.deepEqual(digest(w, workspaceId, recorded), [])
  assert.equal(csv([["=A1", 'hi "John"']]), '"\'=A1","hi ""John"""')
})
