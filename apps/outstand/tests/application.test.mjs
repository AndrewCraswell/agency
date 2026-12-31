import assert from "node:assert/strict"
import { test } from "node:test"
import { activityTargets } from "../src/adapters/activityTargets.ts"
import { DecideReview } from "../src/application/decideReview.ts"
import { manageAccounts } from "../src/application/manageAccounts.ts"
import { OrganizationSession, StaleOrganization } from "../src/application/organizationSession.ts"
import { resourceChanges, applyChanges } from "../src/application/resourceChanges.ts"
import { savePost } from "../src/application/savePost.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"

function sample() {
  const document = emptyOrganization("Owner")
  const workspace = newWorkspace("Cafe")
  document.workspaces.push(workspace)
  const post = createPost("Text", workspace.id, "Hours", "Open from 8.")
  post.channels = ["LinkedIn"]
  document.posts.push(post)

  return { document, revision: 5, choices: [], email: "", demo: true, preview: false, connected: false }
}

await test("opening fails separately from an empty workspace and a retry replaces the failed state", async () => {
  const initial = sample()
  let attempts = 0

  const session = new OrganizationSession({
    async open() {
      if (++attempts === 1) {
        throw new Error("Offline")
      }

      return initial
    }
  })

  const signal = new AbortController().signal
  await session.open(signal)
  assert.equal(session.snapshot().load, "failed")
  const retry = session.open(signal)
  assert.equal(session.snapshot().load, "pending")
  await retry
  assert.equal(session.snapshot().load, "ready")
  assert.equal(session.snapshot().data.workspaces[0].name, "Cafe")
  assert.equal(session.snapshot().version, 5)
})

await test("targeted changes round-trip without touching other workspaces or the baseline", () => {
  const { document } = sample()
  const next = structuredClone(document)
  next.posts[0].body = "Open from 9."
  const changes = resourceChanges(document, next, false)
  assert.deepEqual(
    changes.map((c) => [c.kind, c.id]),
    [["posts", next.posts[0].id]]
  )
  assert.deepEqual(applyChanges(document, changes, false).posts, next.posts)
  assert.equal(document.posts[0].body, "Open from 8.")
  assert.equal(applyChanges(document, [...changes, ...changes], false), undefined)
  assert.equal(applyChanges(document, [{ ...changes[0], id: "missing" }], false), undefined)
  assert.equal(applyChanges(document, [{ ...changes[0], kind: "accounts" }], false), undefined)
  assert.equal(applyChanges(document, [{ kind: "profile", id: "constructor", value: "bad" }], false), undefined)
})

await test("the session coalesces edits, preserves newer work and blocks stale writes", async () => {
  const initial = sample()
  const saved = []

  const session = new OrganizationSession({
    open: async () => initial,
    async commit(account, batch) {
      saved.push(batch)

      if (saved.length === 2) {
        throw new StaleOrganization()
      }

      return { alerts: [], revision: batch.since + 1 }
    }
  })

  await session.open(new AbortController().signal)
  session.change((w) => {
    w.name = "First"
  })
  session.change((w) => {
    w.name = "Second"
  })
  assert.equal(await session.flush(), true)
  assert.equal(saved.length, 1)
  assert.equal(initial.document.name, "")
  assert.equal(saved[0].changes[0].value, "Second")
  session.change((w) => {
    w.name = "Third"
  })
  assert.equal(await session.flush(), false)
  session.change((w) => {
    w.name = "Fourth"
  })
  assert.equal(await session.flush(), false)
  assert.equal(session.snapshot().data.name, "Fourth")
  assert.equal(saved.length, 2)
  assert.equal(session.snapshot().conflicted, true)
  assert.equal(await session.retrySave(), false)
  assert.equal(saved.length, 2)
  assert.equal(await session.reload(), false)
  assert.equal(session.snapshot().data.name, "Fourth")

  initial.revision = 7
  initial.document.name = "From the other tab"
  assert.equal(await session.reload(), true)
  assert.equal(await session.flush(), true)
  assert.equal(session.snapshot().conflicted, false)
  assert.equal(session.snapshot().data.name, "From the other tab")
  session.change((w) => {
    w.name = "Next change"
  })
  assert.equal(await session.flush(), true)
  assert.equal(saved[2].since, 7)
})

await test("repeated retries after a timeout share one write and retain the original revision", async () => {
  const initial = sample()
  const attempts = []

  const session = new OrganizationSession({
    open: async () => initial,
    async commit(_, batch) {
      attempts.push(batch)

      if (attempts.length === 1) {
        throw new DOMException("Timed out", "TimeoutError")
      }

      return { alerts: [], audit: [], revision: batch.since + 1 }
    }
  })

  await session.open(new AbortController().signal)
  session.setPreference("region", "West")
  assert.equal(await session.flush(), false)
  assert.match(session.snapshot().status, /Check your connection/)
  assert.deepEqual(await Promise.all([session.retrySave(), session.retrySave()]), [true, true])
  assert.equal(attempts.length, 2)
  assert.deepEqual(attempts[1], attempts[0])
  assert.equal(session.snapshot().data.preferences.region, "West")
  assert.equal(session.snapshot().status, "Saved")
})

await test("a reviewer and a guest use the same decision handler without HTTP or a database", async () => {
  const state = sample()
  const post = state.document.posts[0]
  const draft = savePost(state.document, { ...post, body: "New hours" }, false)
  assert.equal(draft.revision, post.revision + 1)
  draft.status = "Approved"
  draft.clientReview = ["LinkedIn"]
  draft.reviewRound = "round"
  draft.requiredApprovals = 1
  const input = { revision: 5, post: draft.id, action: "approve", channels: ["LinkedIn"], text: "" }

  const actor = {
    identity: { user: "reviewer", access: "Reviewer", workspaceId: draft.workspaceId, role: "Member" },
    email: "recipient@example.test",
    name: "Recipient"
  }

  const writes = []

  const service = new DecideReview(
    {
      async commit(batch) {
        writes.push({ after: applyChanges(state.document, batch.changes, true), session: batch.guestSession })

        return batch.since + 1
      }
    },
    () => new Date("2026-06-01T00:00:00Z"),
    activityTargets
  )

  const denied = await service.execute(state, input, {
    ...actor,
    guest: { project: () => emptyOrganization(""), session: "unavailable" }
  })

  assert.equal(denied.failure, "forbidden")
  assert.equal(writes.length, 0)
  assert.equal((await service.execute(state, input, actor)).revision, 6)
  assert.equal(
    (await service.execute(state, input, { ...actor, guest: { project: (w) => w, session: "guest" } })).revision,
    6
  )
  assert.equal(writes[1].session, "guest")
  assert.equal(writes[1].after.posts[0].approvals[0].at, "2026-06-01T00:00:00.000Z")
  const guest = writes[1].after.posts[0].approvals[0]
  assert.equal(guest.versions, undefined)
  assert.equal(guest.member, undefined)
  assert.deepEqual(writes[0].after.posts[0].approvals, [
    {
      ...guest,
      member: "reviewer",
      versions: {
        LinkedIn: {
          details: { title: "Hours", date: "", descriptions: [], location: "" },
          caption: "New hours",
          firstComment: "",
          media: []
        }
      }
    }
  ])
  assert.deepEqual(draft.clientReview, ["LinkedIn"])
})

await test("an in-flight save advances the next edit's base without losing alerts or overwriting text", async () => {
  const initial = sample()
  const started = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const writes = []
  const alert = { id: "server-alert", read: false }

  const session = new OrganizationSession({
    open: async () => initial,
    async commit(account, batch) {
      writes.push(batch)

      if (writes.length === 1) {
        started.resolve()
        await finish.promise
      }

      return { revision: batch.since + 1, alerts: [alert] }
    }
  })

  await session.open(new AbortController().signal)
  session.change((w) => {
    w.posts[0].body = "First edit"
  })
  await started.promise
  const pending = session.flush()
  session.change((w) => {
    w.posts[0].body = "Second edit"
  })
  assert.equal(writes.length, 1)
  finish.resolve()
  assert.equal(await pending, true)
  assert.equal(writes.length, 2)
  assert.equal(writes[1].since, 6)
  assert.equal(writes[0].changes[0].value.body, "First edit")
  assert.deepEqual(session.snapshot().data.alerts, [alert])
  assert.equal(session.snapshot().version, 7)
  assert.equal(session.snapshot().data.posts[0].body, "Second edit")
})

await test("an account provider and store can be replaced independently without HTTP, secrets or SQL", async () => {
  const calls = []

  const store = {
    link: async () => ({ profile: "cafe", connection: "current" }),
    isDisconnecting: async (id) => id === "busy",
    setConnection: async (before, after) => {
      calls.push([before, after])

      return false
    }
  }

  const provider = {
    forProfile(id) {
      assert.equal(id, "cafe")

      return {
        accountPlatform: async (account) => (account === "other" ? undefined : "instagram"),
        connect: async () => ({ id: "next", answer: { ok: true } }),
        complete: async (current, choices) => {
          calls.push([current, choices])

          return { ok: true }
        }
      }
    }
  }

  const run = (command) => manageAccounts(store, provider, command)
  assert.equal((await run({ action: "disconnect", account: "other" })).failure, "forbidden")
  assert.equal((await run({ action: "disconnect", account: "busy" })).failure, "conflict")
  assert.equal((await run({ action: "select", connection: "stale", options: ["destination"] })).failure, "conflict")
  assert.equal((await run({ action: "connect", account: "owned", platform: "facebook" })).failure, "forbidden")
  assert.deepEqual(calls, [])
  assert.equal((await run({ action: "connect", platform: "instagram" })).failure, "conflict")
  assert.deepEqual(await run({ action: "select", connection: "current", options: ["destination"] }), { ok: true })
  assert.deepEqual(calls, [
    ["current", "next"],
    ["current", ["destination"]]
  ])
})
