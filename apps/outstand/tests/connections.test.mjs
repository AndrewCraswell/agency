import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { createServer } from "vite"
import { connections } from "../src/adapters/server/accountConnections.server.ts"
import { channelTransport } from "../src/adapters/server/channelTransport.ts"
import { readPortal } from "../src/adapters/server/connectionPortals.server.ts"
import { remoteId } from "../src/domain/connections.ts"
import { database as createDatabase } from "./database.mjs"

const resource = { profileId: "coffee", platform: "googlebusiness" }

const account = {
  ...resource,
  id: "page",
  isActive: true,
  needsReconnection: false,
  status: "connected",
  displayName: "My shop"
}

const session = { ...resource, id: "sign-in", options: null, status: "awaiting_selection" }

const invite = {
  ...resource,
  id: "invite",
  status: "pending",
  inviteUrl: "https://provider.test/share",
  expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString()
}

function page(data, nextCursor = null) {
  return { data, pagination: { nextCursor, hasMore: !!nextCursor } }
}

function setupOrganization(routes, configured = true) {
  const calls = []
  const { sql: database, db } = createDatabase()
  database.exec(`INSERT INTO organizations VALUES('agency',0,'version','{"name":"Agency"}');
    INSERT INTO workspaces VALUES('agency','shop',0,'{"name":"My shop"}');`)

  if (configured) {
    database.exec("INSERT INTO channel_links VALUES('agency','shop','coffee',NULL)")
  }

  const env = {
    DB: db,
    ZERNIO_API_KEY: "test-key",
    BETTER_AUTH_SECRET: "test-organization-secret"
  }

  async function send(url, init) {
    assert.equal(init.headers.get("Authorization"), "Bearer test-key")
    assert.equal(init.redirect, "error")
    const path = init.method + " " + url.replace("https://api.zernio.com/v2/", "")
    calls.push({ path, body: init.body ? JSON.parse(init.body) : null })
    const result = routes[path] instanceof Function ? routes[path](calls.at(-1).body) : routes[path]

    if (!result) {
      throw new Error("Unexpected provider call")
    }

    return result instanceof Response ? result : Response.json(result)
  }

  async function run(body) {
    const request = new Request("https://organization.test/api/connections?workspaceId=shop", {
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined
    })

    return connections(
      request,
      "agency",
      env,
      { displayName: "Alex Smith", workspaces: [{ id: "shop", name: "My shop" }] },
      send
    )
  }

  function visit(token, origin = "https://organization.test", renew = false) {
    const request = new Request("https://organization.test/api/connect", {
      method: "POST",
      headers: { origin },
      body: JSON.stringify({ token, renew })
    })

    return readPortal(request, env, send)
  }

  return { calls, run, visit, database, env, send }
}

const base = {
  "GET accounts?profileId=coffee&limit=50": page([account]),
  "GET connections/invites?profileId=coffee&limit=50": page([invite]),
  "GET accounts/page": account
}

await test("client provisioning, paginated locations, stale selections and cached destinations", async () => {
  const routes = {
    ...base,
    "POST profiles": { id: "coffee" },
    "POST connections": { ...session, status: "awaiting_authorization", authUrl: "https://provider.test/start" },
    "GET connections/sign-in": session,
    "GET connections/sign-in/options?limit=50": page([{ id: "locations/1", name: "One" }], "next"),
    "GET connections/sign-in/options?limit=50&cursor=next": page([{ id: "locations/2", name: "Two" }]),
    "POST connections/sign-in/complete": { ...session, status: "connected" }
  }

  const { run, calls, database } = setupOrganization(routes, false)
  assert.deepEqual((await (await run()).json()).accounts, [])
  assert.equal((await run({ action: "connect", platform: "googlebusiness" })).status, 200)
  assert.equal(calls[1].body.profileId, "coffee")
  assert.equal(calls[1].body.redirectUrl, "https://organization.test/accounts?workspaceId=shop")
  assert.equal((await (await run()).json()).options.length, 2)
  assert.equal(JSON.parse(database.prepare("SELECT data FROM provider_accounts").get().data).name, "My shop")
  const complete = { action: "select", connection: "sign-in", options: ["locations/1", "locations/2"] }
  assert.equal((await run({ ...complete, connection: "old" })).status, 409)
  assert.equal((await run({ ...complete, options: ["not-listed"] })).status, 403)
  assert.equal((await run({ ...complete, options: ["one", "one"] })).status, 400)
  assert.equal((await run(complete)).status, 200)
  assert.deepEqual(calls.at(-1).body, { optionIds: complete.options })
  routes["POST connections/sign-in/complete"] = {
    ...session,
    status: "connected",
    error: { code: "some_options_failed", failed: [{ id: "locations/2" }] }
  }
  const partial = await run(complete)
  assert.equal(partial.status, 409)
  assert.match((await partial.json()).error, /Two/)
})

await test("health, parking, invitation revocation and disconnect jobs verify account ownership", async () => {
  const routes = {
    ...base,
    "POST accounts/page/health-checks": { id: "page" },
    "GET accounts/page/health": {
      ...resource,
      id: "page",
      status: "warning",
      needsReconnect: true,
      canPost: false,
      canFetchAnalytics: true,
      tokenNeedsRefresh: true,
      issues: ["Expired"]
    },
    "POST accounts/park": { results: [{ accountId: "page", result: "parked" }] },
    "POST accounts/unpark": { results: [{ accountId: "page", result: "unparked" }] },
    "POST connections/invites": invite,
    "DELETE connections/invites/invite": new Response(null, { status: 204 }),
    "DELETE accounts/page": { id: "job", status: "queued" },
    "GET jobs/job": { id: "job", status: "running" }
  }

  const { run, calls } = setupOrganization(routes)
  const act = (action) => run({ action, account: "page" })
  assert.equal((await (await act("check")).json()).health.needsReconnect, true)

  for (const action of ["park", "unpark"]) {
    assert.equal((await act(action)).status, 200)
  }

  const result = await run({ action: "invite", account: "page", platforms: ["googlebusiness"] })
  assert.equal(result.status, 200)
  assert.equal(calls.at(-1).body.accountId, "page")
  assert.equal((await run({ action: "revoke", invite: (await result.json()).invite.id })).status, 200)
  assert.equal((await act("disconnect")).status, 202)
  assert.equal((await act("disconnect")).status, 409)
  assert.deepEqual((await (await run()).json()).pending, ["page"])
  routes["GET jobs/job"] = { id: "job", status: "succeeded" }
  routes["GET accounts?profileId=coffee&limit=50"] = page([])
  assert.deepEqual((await (await run()).json()).accounts, [])
  assert.equal(calls.filter((c) => c.path === "DELETE accounts/page").length, 1)
})

await test("rejects foreign profiles, unsafe provider URLs and incorrect blog destinations", async () => {
  const routes = {
    ...base,
    "GET accounts/page": { ...account, profileId: "other" },
    "POST connections": { ...session, authUrl: "http://untrusted.test" }
  }

  const { run, calls } = setupOrganization(routes)
  assert.equal((await run({ action: "disconnect", account: "page" })).status, 403)
  assert.equal((await run({ action: "disconnect", account: "../page" })).status, 400)
  assert.equal(calls.length, 1)
  assert.equal((await run({ action: "connect", platform: "googlebusiness" })).status, 502)
  assert.equal((await run({ action: "connect", platform: "shopify", shop: "bad.example" })).status, 400)
  routes["GET accounts/page"] = { ...account, platform: "shopify" }
  const blogs = "GET blogs?accountId=page&limit=50"
  routes[blogs] = page([{ accountId: "other", id: "entry", title: "News" }])
  assert.equal((await run({ action: "blogs", account: "page" })).status, 403)
  routes[blogs] = page([{ accountId: "page", id: "entry", title: "News" }])
  assert.equal((await (await run({ action: "blogs", account: "page" })).json()).blogs[0].id, "entry")
})

await test("bounded pagination rejects repeated cursors and provider errors never echo secrets", async () => {
  const api = channelTransport("test", async () => Response.json(page(["one"], "same")))
  await assert.rejects(api.list("accounts", remoteId, {}), /incomplete list/)
  const rate = channelTransport("test", async () => Response.json({ error: "secret" }, { status: 429 }))
  await assert.rejects(rate.call("accounts", remoteId), (err) => err.status === 429 && !err.message.includes("secret"))
})

await test("send the reviewed email once, protect the recipient, and reject changed or closed requests", async (t) => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })

  t.after(() => server.close())
  const { connectionEmail } = await server.ssrLoadModule("/src/adapters/server/connectionEmail.server.ts")
  const routes = { ...base, "POST connections/invites": invite }
  const { run, env, send, database, visit } = setupOrganization(routes)
  const mail = []
  let failed = true
  const organization = { name: "Organization & Co", workspaces: [{ id: "shop", name: "My shop" }] }

  const portal = (
    await (
      await run({
        action: "invite",
        platforms: ["googlebusiness"],
        details: { message: "Choose Main Street <script>no()</script>" }
      })
    ).json()
  ).invite

  const preview = { action: "preview", workspaceId: "shop", invite: portal.id, timeZone: "America/Los_Angeles" }

  const config = {
    ...env,
    RESEND_API_KEY: "resend-test",
    MAIL_FROM: "Outstand <connect@example.test>",
    BETTER_AUTH_URL: "https://organization.test"
  }

  async function intercept(url, init) {
    if (url !== "https://api.resend.com/emails") {
      return send(url, init)
    }

    mail.push({
      message: JSON.parse(init.body),
      key: init.headers.get("Idempotency-Key"),
      auth: init.headers.get("Authorization"),
      redirect: init.redirect
    })

    return failed ? new Response(null, { status: 503 }) : Response.json({ id: "message-" + mail.length })
  }

  function email(body, bindings = config, origin = "https://organization.test", demo = false) {
    return connectionEmail(
      new Request(origin + "/api/connection-email", { method: "POST", body: JSON.stringify(body) }),
      "agency",
      bindings,
      organization,
      demo,
      intercept
    )
  }

  const response = await email(preview)
  assert.equal(response.status, 200)
  const draft = await response.json()
  assert.equal(draft.from, config.MAIL_FROM)
  assert.match(draft.html, /Google Business/)
  assert.match(draft.html, /P[DS]T/)
  assert.equal((await email({ ...preview, timeZone: "Invalid/Zone" })).status, 400)
  assert.ok(draft.html.includes(portal.inviteUrl))
  assert.match(draft.html, /&lt;script&gt;/)
  assert.doesNotMatch(draft.html, /provider.test|<script>/)
  const command = { ...preview, action: "send", version: draft.version, recipient: "person@example.test" }
  assert.equal((await email({ ...command, recipient: "wrong" })).status, 400)
  assert.equal((await email({ ...command, html: "untrusted" })).status, 400)
  assert.equal((await email({ ...command, workspaceId: "someone-else" })).status, 403)
  assert.equal((await email({ ...command, invite: randomUUID() })).status, 409)
  assert.equal((await email(command, config, undefined, true)).status, 403)
  assert.equal((await email(command, env)).status, 503)
  assert.equal((await email(command, config, "http://localhost:4137")).status, 503)
  assert.equal((await email({ ...command, version: "f".repeat(64) })).status, 409)
  assert.equal(mail.length, 0)
  assert.equal((await email(command)).status, 502)
  assert.equal(database.prepare("SELECT COUNT(*) AS n FROM connection_emails").get().n, 0)
  failed = false
  const accepted = await email(command)
  assert.equal(accepted.status, 200)
  assert.equal((await accepted.json()).recipient, command.recipient)
  const first = mail[1]
  assert.equal(first.key, mail[0].key)
  assert.ok(first.key.includes(portal.id))
  assert.equal(first.auth, "Bearer resend-test")
  assert.equal(first.redirect, "error")
  assert.equal(first.message.to, command.recipient)
  assert.equal(first.message.subject, draft.subject)
  assert.equal(first.message.html, draft.html)
  assert.ok(first.message.text.includes(portal.inviteUrl))
  assert.equal((await email(command)).status, 409)
  assert.equal(mail.length, 2)
  const reminder = await (await email(preview)).json()
  assert.equal(reminder.recipient, command.recipient)
  assert.match(reminder.subject, /Reminder/)
  assert.equal((await email({ ...command, version: reminder.version })).status, 200)
  assert.notEqual(mail[2].key, first.key)
  const guest = await visit(new URL(portal.inviteUrl).hash.slice(1))
  assert.doesNotMatch(await guest.text(), /person@example|resend-test|message-3/)
  database.prepare("UPDATE connection_portals SET revoked=1 WHERE id=?").run(portal.id)
  assert.equal((await email(command)).status, 409)
  assert.equal(mail.length, 3)
})

await test("one scoped portal tracks multiple sign-ins and revokes only unfinished invitations", async () => {
  const instagram = { ...invite, id: "ig", platform: "instagram", inviteUrl: "https://provider.test/ig" }
  const other = { ...invite, id: "unrelated", platform: "facebook", inviteUrl: "https://provider.test/other" }
  const list = "GET connections/invites?profileId=coffee&limit=50"

  const routes = {
    ...base,
    "POST connections/invites": ({ platform }) => (platform === "instagram" ? instagram : invite),
    [list]: page([instagram, invite, other]),
    "DELETE connections/invites/invite": new Response(null, { status: 204 })
  }

  const { run, visit, calls, database } = setupOrganization(routes)

  const command = {
    action: "invite",
    platforms: ["instagram", "googlebusiness"],
    details: { message: "Please choose the shop on Main Street.", recipient: "client@example.test" }
  }

  for (const invalid of [
    { platforms: [] },
    { platforms: ["instagram", "instagram"] },
    { platforms: ["slack"] },
    { days: 4 },
    { details: { sender: "Impostor" } },
    { details: { message: "x".repeat(1201) } },
    { details: { recipient: "not an address" } },
    { account: "page" }
  ]) {
    assert.equal((await run({ ...command, ...invalid })).status, 400)
  }

  assert.equal(calls.length, 0)
  const created = await (await run(command)).json()
  assert.deepEqual(
    calls.map((c) => c.body),
    command.platforms.map((platform) => ({ profileId: "coffee", platform, expiresInDays: 7 }))
  )
  const { inviteUrl, id } = created.invite
  const token = new URL(inviteUrl).hash.slice(1)
  assert.equal(inviteUrl.split("#")[0], "https://organization.test/connect")
  assert.doesNotMatch(
    JSON.stringify(database.prepare("SELECT * FROM connection_portals").get()),
    /provider.test|connect#/
  )
  assert.equal((await visit(token, "https://other.test")).status, 403)
  assert.equal((await visit(token.slice(0, -1) + (token.endsWith("0") ? "1" : "0"))).status, 410)
  assert.equal((await visit(token + "z")).status, 410)
  assert.equal(calls.length, 2)
  const view = await visit(token)
  assert.equal(view.headers.get("cache-control"), "private, no-store")
  const checklist = await view.json()
  assert.equal(checklist.workspaceName, "My shop")
  assert.equal(checklist.organizationName, "Agency")
  assert.equal(checklist.sender, "Alex Smith")
  assert.equal(checklist.message, command.details.message)
  assert.doesNotMatch(JSON.stringify(checklist), /client@example.test/)
  assert.equal((await visit(token, undefined, true)).status, 403)
  assert.deepEqual(
    checklist.steps.map((s) => s.platform),
    command.platforms
  )
  assert.doesNotMatch(JSON.stringify(checklist), /unrelated|coffee|provider.test\/other|profileId|inviteUrl/)
  database
    .prepare("INSERT INTO provider_accounts VALUES('agency','shop','social',?)")
    .run(JSON.stringify({ name: "@myshop" }))
  routes[list] = page([{ ...instagram, accountId: "social", status: "used" }, invite, other])
  const partial = await (await visit(token)).json()
  assert.deepEqual(partial.steps[0], { platform: "instagram", connected: true, name: "@myshop" })
  assert.equal(partial.steps[1].url, invite.inviteUrl)
  const { invites } = await (await run()).json()
  assert.equal(invites.length, 1)
  assert.equal(invites[0].inviteUrl, inviteUrl)
  assert.equal(invites[0].recipient, command.details.recipient)
  assert.deepEqual(
    invites[0].steps.map((s) => s.connected),
    [true, false]
  )
  assert.equal((await run({ action: "revoke", invite: id })).status, 200)
  assert.equal((await visit(token)).status, 410)
  assert.deepEqual(
    calls.filter((c) => c.path.startsWith("DELETE")).map((c) => c.path),
    ["DELETE connections/invites/invite"]
  )
})

await test("portal creation rolls back a partial request and hides expired or foreign invitations", async () => {
  const path = "POST connections/invites"
  const list = "GET connections/invites?profileId=coffee&limit=50"

  const routes = {
    ...base,
    [path]: ({ platform }) => (platform === "instagram" ? new Response(null, { status: 400 }) : invite),
    "DELETE connections/invites/invite": new Response(null, { status: 204 })
  }

  const { run, calls, database, visit } = setupOrganization(routes)
  assert.equal((await run({ action: "invite", platforms: ["googlebusiness", "instagram"] })).status, 400)
  assert.equal(calls.at(-1).path, "DELETE connections/invites/invite")
  assert.equal(database.prepare("SELECT count(*) AS n FROM connection_portals").get().n, 0)
  const result = await (await run({ action: "invite", platforms: ["googlebusiness"] })).json()
  const token = new URL(result.invite.inviteUrl).hash.slice(1)
  routes[list] = page([{ ...invite, profileId: "foreign" }])
  assert.equal((await visit(token)).status, 503)
  routes[list] = page([{ ...invite, status: "used" }])
  assert.deepEqual((await (await visit(token)).json()).steps, [{ platform: "googlebusiness", connected: true }])
  routes[list] = page([])
  assert.equal((await visit(token)).status, 410)
  routes[list] = page([invite])
  database.exec("UPDATE connection_portals SET expires=0")
  assert.equal((await visit(token)).status, 410)
  const before = calls.length
  assert.deepEqual(await (await visit(token)).json(), { expired: true, requested: false })
  assert.deepEqual(await (await visit(token, undefined, true)).json(), { expired: true, requested: true })
  const renewed = database.prepare("SELECT renewal FROM connection_requests").get().renewal
  assert.ok(renewed)
  await visit(token, undefined, true)
  assert.equal(database.prepare("SELECT renewal FROM connection_requests").get().renewal, renewed)
  assert.equal(calls.length, before)
  const { invites } = await (await run()).json()
  assert.equal(invites[0].renewalRequested, true)
  assert.equal(invites[0].inviteUrl, undefined)
  const replacement = { action: "invite", platforms: ["googlebusiness"], replaces: result.invite.id }
  assert.equal((await run({ ...replacement, replaces: crypto.randomUUID() })).status, 403)
  const fresh = await (await run(replacement)).json()
  assert.ok(fresh.invite.inviteUrl)
  assert.notEqual(fresh.invite.inviteUrl, result.invite.inviteUrl)
  assert.equal((await run(replacement)).status, 403)
  assert.equal((await (await visit(token, undefined, true)).json()).requested, undefined)
})
