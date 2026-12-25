import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { compute, getSnapshot } from "@drizzle-lab/visualizer"
import { chromium } from "@playwright/test"
import { parse } from "yaml"
import * as schema from "../src/db/schema.ts"
import { bootstrapSql } from "../tools/schema.mjs"
import { database } from "./database.mjs"

await test("Drizzle Lab, the worker bootstrap and SQLite expose the same objects and relationships", (t) => {
  const ddl = readFileSync(new URL("../src/adapters/server/schema.sql", import.meta.url), "utf8").replaceAll(
    "\r\n",
    "\n"
  )

  assert.equal(bootstrapSql(), ddl, "Run node tools/schema.mjs to refresh the worker bootstrap")
  const { sql } = database()
  t.after(() => sql.close())
  sql.exec(ddl)
  const { nodes, edges } = compute(getSnapshot(schema, "sqlite"))

  const objects = sql
    .prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%'")
    .all()

  assert.deepEqual(
    nodes.map((n) => n.data.name).sort((a, b) => a.localeCompare(b)),
    objects.map((o) => o.name).sort((a, b) => a.localeCompare(b))
  )

  const references = sql
    .prepare(
      "SELECT m.name, f.[from] source, f.[table] parent, f.[to] target FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f WHERE m.type='table'"
    )
    .all()

  const columns = nodes.flatMap((n) => n.data.foreignKeys ?? [])

  const expected = references
    .map((r) => [r.name, r.source, r.parent, r.target].join("."))
    .sort((a, b) => a.localeCompare(b))

  assert.deepEqual(
    columns.map((k) => [k.tableFrom, k.columnFrom, k.tableTo, k.columnTo].join(".")).sort((a, b) => a.localeCompare(b)),
    expected
  )
  assert.equal(edges.length, expected.length)
  sql.exec("INSERT INTO organizations VALUES('organization',0,'','{}')")
  sql.exec("INSERT INTO workspaces VALUES('organization','c',0,'{}')")
  sql.exec("INSERT INTO organizations VALUES('other',0,'','{}')")
  const account = sql.prepare("INSERT INTO accounts VALUES(?,?,0,?)")
  const scoped = JSON.stringify({ workspaceId: "c" })
  account.run("organization", "one", scoped)
  account.run("organization", "two", scoped)
  assert.throws(() => account.run("other", "unrelated", scoped), /FOREIGN KEY/)
  assert.throws(() => account.run("organization", "missing", "{}"), /NOT NULL/)
  const report = sql.prepare("INSERT INTO reports VALUES('organization',?,0,?)")
  const copy = JSON.stringify({ workspaceId: "c", period: "2026-11", sourceReport: "prior" })
  report.run("a", copy)
  assert.throws(() => report.run("b", copy), /UNIQUE/)
  assert.throws(() => report.run("bad", "invalid"), /NOT NULL/)
  assert.throws(() => sql.exec("INSERT INTO commit_checks VALUES(0)"), /resource_changed/)
})

await test("local tools render the contract and a focused schema without invoking app routes", async (t) => {
  const baseURL = "http://127.0.0.1:4137"
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())

    if (
      url.protocol === "data:" ||
      url.protocol === "blob:" ||
      (url.origin === baseURL && !url.pathname.startsWith("/api/"))
    ) {
      return route.continue()
    }

    errors.push(url.origin + url.pathname)

    return route.abort()
  })
  const spec = parse(readFileSync(new URL("../docs/openapi.yaml", import.meta.url), "utf8"))
  const methods = Object.values(spec.paths).flatMap((path) => Object.values(path).filter((op) => op.operationId))
  await page.goto("/dev/api")
  await page.locator(".opblock").first().waitFor()
  assert.equal(await page.locator(".opblock").count(), methods.length)
  await page.locator(".opblock-post .opblock-summary-control").first().click()
  await page.locator(".opblock-post .responses-wrapper").first().waitFor()
  assert.equal(await page.locator(".try-out__btn").count(), 0)
  await page.getByRole("link", { name: "App routes" }).click()
  await page.getByText("/api/organization-tokens", { exact: true }).waitFor()
  await page.getByRole("link", { name: "Database" }).click()
  const selector = page.getByLabel("Focus on")
  await selector.selectOption("")
  await page.locator(".react-flow__node").getByText("api_receipts", { exact: true }).waitFor()
  assert.equal(await page.locator(".react-flow__node").count(), compute(getSnapshot(schema, "sqlite")).nodes.length)
  const areas = await selector.locator('optgroup[label="Areas"] option').allTextContents()

  for (const label of areas) {
    await selector.selectOption({ label })
    const nodes = page.locator(".react-flow__node")
    await nodes.first().waitFor()
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll(".react-flow__node")).every(
        (node) => node.getBoundingClientRect().width > 0 && getComputedStyle(node).visibility === "visible"
      )
    )

    const overlaps = await nodes.evaluateAll((elements) => {
      const boxes = elements.map((e) => e.getBoundingClientRect())

      return boxes.flatMap((a, i) =>
        boxes.flatMap((b, j) =>
          i < j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
            ? [elements[i].dataset.id + " overlaps " + elements[j].dataset.id]
            : []
        )
      )
    })

    assert.deepEqual(overlaps, [], label + " " + overlaps.join(", "))
  }

  await selector.selectOption("reports")
  await page.getByText("Inspect reports").click()
  await page.getByText("one_generated_report").first().waitFor()
  await selector.selectOption("reservations")
  await page.locator(".react-flow__node").getByText("reservations", { exact: true }).waitFor()
  assert.equal(await page.locator(".react-flow__node").count(), 4)
  await selector.selectOption("organization_projection")
  await page.locator(".react-flow__node").getByText("organization_projection", { exact: true }).first().waitFor()
  assert.deepEqual(errors, [])
})
