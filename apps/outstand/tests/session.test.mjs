import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { scopeKey } from "../src/adapters/scope.ts"
import { resourceChanges } from "../src/application/resourceChanges.ts"
import { resourcePatch } from "../src/application/resourcePatch.ts"
import { savePost } from "../src/application/savePost.ts"
import { workspaceQueries } from "../src/application/workspaceQueries.ts"
import catalog from "../src/catalog.json" with { type: "json" }
import { approveInternally, requestReview } from "../src/domain/approval.ts"
import { commentKey, createPost, newWorkspace } from "../src/domain/posts.ts"
import { byChannel, totals } from "../src/domain/reports.ts"
import { capture } from "./view.mjs"

const origin = "http://127.0.0.1:4137"

function browser() {
  const credentials = { name: "Test organization", email: randomUUID() + "@example.test", password: randomUUID() }

  let baseline

  let cookie = "",
    scope = ""

  async function request(path, body, method = body ? "POST" : "GET", host = origin) {
    const options = {
      method,
      headers: { cookie, "X-Outstand-Scope": scope, origin: host, "content-type": "application/json" }
    }

    if (method === "PATCH") {
      const patch = body.document?.workspaces
        ? resourcePatch({
            since: body.revision,
            changes: resourceChanges(baseline.document, body.document, baseline.demo)
          })
        : { suffix: "", body: body, headers: {} }

      path = "organizations/" + (baseline.session?.organizationId ?? "sample") + patch.suffix
      options.headers["If-Match"] = patch.headers["If-Match"] ?? ""
      options.body = JSON.stringify(patch.body)
    } else if (body) {
      options.body = JSON.stringify(body)
    }

    const result = await fetch(origin + "/api/" + path, options)

    if (method === "PATCH" && result.ok) {
      baseline = { ...baseline, document: structuredClone(body.document) }
    }

    const auth = result.headers
      .getSetCookie()
      .find((s) => s.includes("session_token=") || s.startsWith("outstand_demo="))

    if (auth) {
      cookie = auth.split(";")[0]
    }

    if (path === "organization" && method === "GET" && result.ok) {
      const state = await result.clone().json()
      baseline = state
      scope = state.session ? scopeKey(state.session) : ""
    }

    return result
  }

  return {
    request,
    credentials,
    async signInPage(page) {
      const [name, value] = cookie.split("=")
      await page.context().addCookies([{ name, value, url: origin }])
    },
    register: () => request("auth/sign-up/email", credentials),
    signIn: () => request("auth/sign-in/email", credentials),
    write: (document, revision, host) => request("organization", { revision, document }, "PATCH", host)
  }
}

await test("a signed-in reviewer compares a revised caption and first comment with their own decision", async (t) => {
  const studio = browser()
  const client = browser()
  const read = async (person) => (await person.request("organization")).json()

  for (const person of [studio, client]) {
    assert.equal((await person.register()).status, 200)
    await read(person)
  }

  const { document, revision } = await read(studio)
  const workspace = newWorkspace("Local cafe")
  document.workspaces.push(workspace)
  const post = createPost("Text", workspace.id, "Saturday hours", "Our doors open at eight.")
  post.channels = ["LinkedIn"]
  post.clientReview = ["LinkedIn"]
  post.variants[commentKey("LinkedIn")] = "See the menu on Friday."
  const now = new Date()
  document.posts.push(approveInternally(document, requestReview(document, post, now), now))
  assert.equal((await studio.write(document, revision)).status, 200)

  const invited = await studio.request("organizations", {
    action: "invite",
    role: "Member",
    grants: { [workspace.id]: "Reviewer" },
    email: client.credentials.email
  })

  assert.equal(invited.status, 201)
  const token = new URL((await invited.json()).link).hash.slice(1)
  assert.equal((await client.request("organizations", { action: "accept", token })).status, 200)
  const shared = await read(client)
  const vote = { action: "approve", channels: ["LinkedIn"], text: "", revision: shared.revision, post: post.id }
  assert.equal((await client.request("review-decisions", vote)).status, 200)
  const approved = await read(studio)
  const before = approved.document.posts[0]

  const changed = savePost(
    approved.document,
    {
      ...before,
      body: "Our doors open at nine.",
      status: "In review",
      clientReview: ["LinkedIn"],
      variants: { [commentKey("LinkedIn")]: "See the menu on Thursday." }
    },
    false
  )

  Object.assign(changed, approveInternally(approved.document, changed, now))
  assert.equal((await studio.write(approved.document, approved.revision)).status, 200)
  const updated = await read(client)
  const previous = updated.document.posts[0].previousApproval.LinkedIn
  assert.equal(previous.caption, post.body)
  assert.equal(previous.firstComment, post.variants[commentKey("LinkedIn")])
  const chromiumBrowser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => chromiumBrowser.close())
  const page = await chromiumBrowser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" })
  await client.signInPage(page)
  await page.goto(origin + "/" + catalog["07.09"].path)
  const compare = page.getByRole("button", { name: "Compare versions", exact: true })
  await compare.press("Enter")
  const dialog = page.getByRole("dialog", { name: post.title })

  for (const text of [
    "Our doors open at eight.",
    "Our doors open at nine.",
    "See the menu on Friday.",
    "See the menu on Thursday."
  ]) {
    await expect(dialog).toContainText(text)
  }

  await capture(page, "07.09-comparison")
  await page.keyboard.press("Escape")
  await expect(compare).toBeFocused()

  const comment = page.getByRole("textbox", { name: "Add a comment" })
  await comment.fill("The new hours look right.")
  await page.getByRole("button", { name: "Clear comment draft" }).press("Enter")
  await expect(comment).toHaveValue("")
  await page.getByRole("button", { name: "Restore comment draft" }).press("Enter")
  await expect(comment).toHaveValue("The new hours look right.")
  await expect(comment).toBeFocused()
  await comment.press("Enter")
  await expect(comment).toHaveValue("")
  await expect(comment).toBeFocused()
  await expect(page.getByRole("button", { name: "Restore comment draft" })).toHaveCount(0)
  await expect(page.getByText("The new hours look right.", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: /^Approve LinkedIn/ }).press("Enter")
  await page.getByRole("dialog").getByRole("button", { name: "Approve LinkedIn" }).press("Enter")
  await expect(page.getByRole("heading", { name: "You’re all caught up" })).toBeVisible()
  const details = page.locator("details").filter({ hasText: post.title })
  await details.locator("summary").press("Enter")
  await expect(details).toContainText("See the menu on Thursday.")
  await expect(details).toContainText("The new hours look right.")
  await expect(details.getByRole("list", { name: "Approval history" })).toContainText("You approved")
  await capture(page, "07.08-history")
  await page.getByRole("button", { name: "Return to calendar" }).press("Enter")
  await expect(page.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true")
})

await test("local Worker validates the session, owner and revision", async () => {
  const alice = browser(),
    bob = browser()

  assert.equal((await alice.request("connections")).status, 401)
  const sample = await (await alice.request("organization")).json()
  assert.equal(sample.demo, true)
  assert.ok(sample.document.posts.length > 0)
  assert.equal((await alice.register()).status, 200)
  const first = await (await alice.request("organization")).json()
  assert.equal(first.demo, false)
  assert.equal(first.document.workspaces.length, 0)
  const document = { ...first.document, name: "Test agency" }
  assert.equal((await alice.write(document, 0, "https://other.example")).status, 403)
  assert.equal((await alice.request("organization", { document: {}, revision: 0 }, "PATCH")).status, 400)
  const workspace = sample.document.workspaces[0]
  assert.equal((await alice.write({ ...document, workspaces: [workspace, workspace] }, 0)).status, 400)
  assert.equal((await alice.write({ ...document, selected: "missing" }, 0)).status, 400)
  assert.equal((await alice.write(document, 0)).status, 200)
  assert.equal((await alice.write(document, 0)).status, 412)
  assert.equal((await alice.write(document, 1)).status, 200)
  assert.equal((await bob.register()).status, 200)
  const second = await (await bob.request("organization")).json()
  assert.equal(second.document.name, "")
  const plan = "organizations/" + first.session.organizationId + "/weekly-plans/2026-06-08"
  assert.equal((await alice.request(plan)).status, 200)
  assert.equal((await bob.request(plan)).status, 404)
  assert.equal((await alice.request("auth/sign-out", {})).status, 200)
  assert.equal((await alice.request("connections")).status, 401)
  assert.equal((await alice.signIn()).status, 200)
  const saved = await (await alice.request("organization")).json()
  assert.equal(saved.revision, 2)
  const { audit, ...organization } = saved.document
  assert.equal(audit.length, 1)
  assert.equal(audit[0].actor, alice.credentials.name)
  assert.deepEqual(organization, document)
})

await test("D1 returns a full sample for each client and preserves stored changes", async () => {
  const sample = browser()
  const { document, revision } = await (await sample.request("organization")).json()
  assert.equal(document.workspaces.length, 6)

  for (const { id } of document.workspaces) {
    const query = workspaceQueries({ ...document, selected: id })

    for (const state of ["Open", "Later", "Done"]) {
      assert.ok(query.inbox(state).length)
    }

    for (const state of ["In review", "Changes requested", "Approved", "Scheduled"]) {
      assert.ok(query.approvals(state).length)
    }

    for (const rows of [query.conversations, query.reports, query.analytics, query.reportMetrics]) {
      assert.ok(rows.length > 0 && rows.every((r) => r.workspaceId === id))
    }

    const perChannel = byChannel(query.analytics)
    assert.equal(
      totals(query.analytics).followers,
      perChannel.reduce((sum, m) => sum + m.followers, 0)
    )
  }

  document.conversations[0].notes.push("Keep this private")
  assert.equal((await sample.write(document, revision)).status, 200)
  const refreshed = (await (await sample.request("organization")).json()).document
  assert.equal(refreshed.audit[0].action, "Inbox")
  assert.equal(refreshed.audit[0].actor, document.displayName)
  assert.deepEqual(refreshed.audit.slice(1), document.audit)
  assert.deepEqual({ ...refreshed, audit: document.audit }, document)
})

await test("organizations enforce workspace grants, invitations, privacy, review versions and ownership on the Worker", async () => {
  const alice = browser(),
    bob = browser(),
    eve = browser()

  async function open(person) {
    const res = await person.request("organization")
    assert.equal(res.status, 200)

    return res.json()
  }

  const sample = (await open(alice)).document

  for (const user of [alice, bob, eve]) {
    assert.equal((await user.register()).status, 200)
    await open(user)
  }

  const original = await open(alice)
  const [one, two] = sample.workspaces.slice(0, 2).map((c) => ({ ...c, cover: "", logo: "", templates: [] }))

  const candidate = {
    ...createPost("Text", one.id, "Review a new post", "First draft"),
    status: "Approved",
    clientReview: ["LinkedIn"],
    variants: { X: "hidden", LinkedIn: "shared" },
    history: [createPost("Text", one.id, "Private", "secret")],
    revision: 2,
    notes: ["private"],
    comments: [{ author: "Test", private: true, text: "private", at: "now" }]
  }

  const now = new Date()
  const approve = (post) => approveInternally(original.document, requestReview(original.document, post, now), now)
  const item = approve(candidate)
  const other = approve({ ...candidate, id: "others", workspaceId: two.id, history: [] })
  assert.equal(
    (await alice.write({ ...original.document, name: "Team", workspaces: [one, two], posts: [item, other] }, 0)).status,
    200
  )
  const owner = (await open(alice)).session
  const manage = (u, action) => u.request("organizations", action)
  const invite = { action: "invite", email: bob.credentials.email, role: "Member", grants: { [one.id]: "Reviewer" } }
  const res = await manage(alice, invite)
  assert.equal(res.status, 201)
  const accept = { action: "accept", token: new URL((await res.json()).link).hash.slice(1) }
  assert.equal((await manage(eve, accept)).status, 403)
  assert.equal((await manage(bob, accept)).status, 200)
  const shared = await open(bob)
  assert.equal(shared.session.organizationId, owner.organizationId)
  assert.equal(shared.session.access, "Reviewer")
  assert.equal(shared.document.workspaces.length, 1)
  assert.equal(shared.document.posts.length, 1)
  assert.deepEqual(shared.document.posts[0].comments, [])
  assert.deepEqual(shared.document.posts[0].notes, [])
  assert.deepEqual(shared.document.posts[0].history, [])
  assert.deepEqual(shared.document.posts[0].variants, { LinkedIn: "shared" })
  assert.equal((await manage(bob, accept)).status, 403)
  assert.equal((await manage(bob, invite)).status, 403)
  assert.equal((await bob.request("organizations")).status, 403)
  assert.equal((await bob.request("connections?workspaceId=" + one.id)).status, 403)
  assert.equal((await bob.write(shared.document, shared.revision)).status, 403)
  const approval = { action: "approve", text: "Reviewed", revision: shared.revision, post: item.id }
  assert.equal((await bob.request("review-decisions", { ...approval, post: other.id })).status, 403)
  assert.equal((await bob.request("review-decisions", approval)).status, 200)
  assert.equal((await bob.request("review-decisions", approval)).status, 409)
  const verified = await open(alice)
  assert.deepEqual(verified.document.posts[0].clientReview, [])
  assert.equal(verified.document.posts[0].comments.length, 2)
  const id = shared.session.user
  assert.equal(
    (await manage(alice, { action: "update", id, role: "Member", grants: { [one.id]: "Contributor" } })).status,
    200
  )
  assert.equal((await bob.request("review-decisions", approval)).status, 409)
  const writer = await open(bob)
  assert.equal(writer.session.access, "Contributor")
  const draft = { ...candidate, id: "new-draft", status: "Draft", delivery: undefined, comments: [], clientReview: [] }

  const writePost = (extra) =>
    bob.write({ ...writer.document, posts: [...writer.document.posts, { ...draft, ...extra }] }, writer.revision)

  assert.equal((await writePost({ status: "Scheduled" })).status, 403)
  assert.equal((await writePost({ id: other.id })).status, 403)
  assert.equal((await writePost({ workspaceId: two.id })).status, 400)
  assert.equal((await writePost({})).status, 200)
  assert.equal((await open(alice)).document.posts.find((p) => p.id === other.id).workspaceId, two.id)
  assert.equal((await manage(alice, { action: "update", id, role: "Admin", grants: {} })).status, 200)
  const admin = await open(bob)
  assert.equal(admin.session.access, "Admin")
  assert.equal((await bob.write({ ...admin.document, preferences: { plan: "Free" } }, admin.revision)).status, 403)
  assert.equal((await manage(alice, { action: "transfer", id })).status, 200)
  assert.equal((await open(bob)).session.role, "Owner")
  assert.equal((await open(alice)).session.role, "Admin")
  assert.equal((await manage(alice, { action: "remove", id })).status, 403)
  assert.equal((await manage(bob, { action: "remove", id: owner.user })).status, 200)
  assert.notEqual((await open(alice)).session.organizationId, owner.organizationId)
  assert.equal(
    (await manage(alice, { action: "switch", organizationId: owner.organizationId, workspaceId: "" })).status,
    403
  )
  assert.equal((await manage(bob, { action: "create", name: "A second organization" })).status, 200)
  assert.equal((await bob.write(admin.document, admin.revision)).status, 409)
  assert.equal((await open(bob)).document.name, "A second organization")
  assert.equal(
    (await manage(bob, { action: "switch", organizationId: owner.organizationId, workspaceId: "" })).status,
    200
  )
  assert.equal((await open(bob)).document.name, "Team")
})

await test("workspace admins cannot read or remove another workspace grant, and replaced links cannot be used", async () => {
  const owner = browser(),
    manager = browser(),
    writer = browser()

  const open = async (u) => (await u.request("organization")).json()
  const manage = (u, cmd) => u.request("organizations", cmd)
  const sample = (await open(owner)).document

  for (const u of [owner, manager, writer]) {
    await u.register()
    await open(u)
  }

  const workspaces = sample.workspaces
    .slice(0, 2)
    .map(({ id, name }) => ({ id, name, site: "", goal: 0, voice: "", hashtags: "", location: "" }))

  const [first, second] = workspaces.map((c) => c.id)
  assert.equal((await owner.write({ ...(await open(owner)).document, workspaces }, 0)).status, 200)

  async function invite(u, grants) {
    const res = await manage(owner, { action: "invite", email: u.credentials.email, grants, role: "Member" })

    return new URL((await res.json()).link).hash.slice(1)
  }

  const token = await invite(manager, { [first]: "Admin" })
  const initial = await (await manage(owner)).json()
  const id = initial.invitations[0].id
  const renewed = await manage(owner, { action: "renew", id })
  assert.equal((await manage(manager, { action: "accept", token })).status, 403)
  const replacement = new URL((await renewed.json()).link).hash.slice(1)
  assert.equal((await manage(manager, { action: "accept", token: replacement })).status, 200)
  const context = await open(manager)
  assert.equal(context.session.access, "Admin")
  const key = await invite(writer, { [first]: "Contributor", [second]: "Editor" })
  assert.equal((await manage(writer, { action: "accept", token: key })).status, 200)
  const target = (await open(writer)).session.user
  const roster = await (await manage(manager)).json()
  assert.deepEqual(roster.members.find((m) => m.id === target).grants, { [first]: "Contributor" })
  assert.equal((await manage(manager, { action: "update", id: target, role: "Admin", grants: {} })).status, 403)
  assert.equal(
    (await manage(manager, { action: "update", id: target, role: "Member", grants: { [second]: "Admin" } })).status,
    403
  )
  assert.equal(
    (await manage(manager, { action: "update", id: target, role: "Member", grants: { [first]: "Reviewer" } })).status,
    200
  )
  assert.equal((await open(writer)).session.access, "Reviewer")
  assert.equal((await manage(manager, { action: "remove", id: target })).status, 200)
  const remaining = await open(writer)
  assert.equal(remaining.session.workspaceId, second)
  assert.equal(remaining.session.access, "Editor")
  assert.equal((await manage(manager, { action: "remove", id: target })).status, 403)
  assert.equal(
    (await manage(manager, { action: "switch", organizationId: context.session.organizationId, workspaceId: second }))
      .status,
    403
  )
})

await test("report links freeze selected sections, stay isolated and cannot survive revocation", async () => {
  const owner = browser()
  const other = browser()
  const reader = browser()
  const { document, revision } = await (await owner.request("organization")).json()
  await other.request("organization")
  const row = document.reports.find((r) => !r.sentAt)
  row.recipient = "private@example.test"
  row.body = "Approved summary"
  row.sections = ["Clicks"]
  document.preferences["nextSteps-" + row.id] = "Internal draft"
  document.preferences["showNext-" + row.id] = "off"
  assert.equal((await owner.write(document, revision)).status, 200)
  const command = { action: "create", report: row.id, recipient: null, revision: revision + 1 }
  assert.equal((await other.request("report-links", command)).status, 403)
  assert.equal((await owner.request("report-links", { ...command, revision })).status, 409)
  const created = await owner.request("report-links", command)
  assert.equal(created.status, 200)
  const { url } = await created.json()
  const token = new URL(url).hash.slice(1)
  const load = () => reader.request("shared-report", { token })
  assert.equal((await owner.request("report-links", command)).status, 409)
  row.body = "New draft"
  assert.equal((await owner.write(document, revision + 1)).status, 200)
  const copy = await (await load()).json()
  assert.equal(copy.body, "Approved summary")
  assert.equal(copy.next, "")
  assert.deepEqual(
    copy.metrics.map((item) => item.label),
    ["Link clicks"]
  )
  assert.equal(JSON.stringify(copy).includes(row.recipient), false)
  assert.equal((await reader.request("shared-report", { token: "invalid" })).status, 404)
  const revoke = { ...command, action: "revoke", revision: revision + 2 }
  assert.equal((await other.request("report-links", revoke)).status, 403)
  assert.equal((await load()).status, 200)
  const history = await (await owner.request("report-links", revoke)).json()
  assert.deepEqual(
    history.history.map((e) => e.action),
    ["Access revoked", "First opened", "Link created"]
  )
  assert.equal((await load()).status, 404)
  const rotated = await (await owner.request("report-links", { ...command, revision: revision + 2 })).json()
  assert.notEqual(rotated.url, url)
  assert.equal((await load()).status, 404)
  assert.equal((await owner.request("report-links", revoke)).status, 200)
})

await test("a restricted report requires the invited client reviewer, even with a valid link", async () => {
  const agency = browser()
  const reviewer = browser()
  const other = browser()
  const sample = await (await agency.request("organization")).json()
  const brand = { ...sample.document.workspaces[0], logo: "", cover: "", templates: [] }

  const r = {
    ...sample.document.reports[0],
    recipient: reviewer.credentials.email,
    workspaceId: brand.id,
    snapshot: undefined
  }

  for (const person of [agency, reviewer, other]) {
    assert.equal((await person.register()).status, 200)
    await person.request("organization")
  }

  const state = await (await agency.request("organization")).json()
  assert.equal(
    (await agency.write({ ...state.document, workspaces: [brand], reports: [r] }, state.revision)).status,
    200
  )

  const command = {
    action: "create",
    report: r.id,
    recipient: reviewer.credentials.email,
    revision: state.revision + 1
  }

  assert.equal((await agency.request("report-links", command)).status, 422)

  const invite = await agency.request("organizations", {
    action: "invite",
    role: "Member",
    email: reviewer.credentials.email,
    grants: { [brand.id]: "Reviewer" }
  })

  assert.equal(invite.status, 201)
  const invitation = new URL((await invite.json()).link).hash.slice(1)
  assert.equal((await reviewer.request("organizations", { action: "accept", token: invitation })).status, 200)
  const viewer = await (await reviewer.request("organization")).json()
  const refreshed = await (await agency.request("organization")).json()
  const access = await agency.request("report-links", { ...command, revision: refreshed.revision })
  assert.equal(access.status, 200)
  const issued = await access.json()
  assert.equal(issued.restrictedTo, reviewer.credentials.email)
  const body = { token: new URL(issued.url).hash.slice(1) }
  assert.equal((await browser().request("shared-report", body)).status, 401)
  assert.equal((await other.request("shared-report", body)).status, 403)
  const allowed = await reviewer.request("shared-report", body)
  assert.equal(allowed.status, 200)
  const copy = await allowed.json()
  assert.equal(copy.workspaceName, brand.name)
  assert.equal("recipient" in copy, false)
  assert.equal((await agency.request("organizations", { action: "remove", id: viewer.session.user })).status, 200)
  assert.equal((await reviewer.request("shared-report", body)).status, 404)
})

await test("organization bearer grants require the issuing session and its original scope", async () => {
  const person = browser()
  assert.equal((await person.register()).status, 200)
  const state = await (await person.request("organization")).json()
  const result = await person.request("organization-tokens", {})
  assert.equal(result.status, 201)
  const { token } = await result.json()
  const url = origin + "/api/organizations/" + state.session.organizationId + "/reviews"
  const read = () => fetch(url, { headers: { Authorization: "Bearer " + token } })
  assert.equal((await read()).status, 200)
  assert.equal((await person.request("auth/sign-out", {})).status, 200)
  assert.equal((await read()).status, 401)
})
