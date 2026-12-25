import assert from "node:assert/strict"
import { mkdirSync, writeFileSync } from "node:fs"
import { requireSandbox, sandbox } from "./view.mjs"

await requireSandbox()

const response = await fetch(sandbox + "/api/organization", { redirect: "error" })

assert.equal(response.ok, true)

const organization = await response.json()

assert.ok(organization.demo && !organization.session && !organization.remindersDue, "Use a fresh sample organization")

const cookie = response.headers
  .getSetCookie()
  .find((item) => item.startsWith("outstand_demo="))
  ?.split(";")[0]

assert.ok(cookie)

async function readAccess(path, query) {
  const res = await fetch(sandbox + "/api/" + path, {
    redirect: "error",
    method: "POST",
    headers: { origin: sandbox, cookie, "Content-Type": "application/json", "X-Outstand-Preview": "0" },
    body: JSON.stringify(query)
  })

  assert.equal(res.status, 200)

  return res.json()
}

const reviews = await readAccess("guest-links", { action: "list", workspaceId: organization.document.workspaces[0].id })

const reports = await readAccess("report-links", {
  action: "status",
  report: organization.document.reports[0].id,
  revision: organization.revision,
  recipient: null
})

assert.equal(reviews.links.length, 0)

assert.ok(!reports.url && !reports.history.length, "Use a sample with no shared links")

mkdirSync(new URL("./visual/", import.meta.url), { recursive: true })

writeFileSync(
  new URL("./visual/sample.json", import.meta.url),
  JSON.stringify({ captured: new Date(), organization, reviews, reports }, null, 2) + "\n"
)
