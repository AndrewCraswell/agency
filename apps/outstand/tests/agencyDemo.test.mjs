import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { hasValidReferences, organizationResponse } from "../src/domain/model.ts"
import { capture, requireSandbox, sandbox } from "./view.mjs"

await test("the agency demo reopens the same client history, with independent changes in each sample", async (t) => {
  await requireSandbox()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())

  const page = await browser.newPage({
    baseURL: sandbox,
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce"
  })

  page.setDefaultTimeout(30000)
  const read = async () => organizationResponse.parse(await (await page.request.get("/api/organization")).json())
  const button = (name) => page.getByRole("button", { name, exact: true })

  async function open() {
    await page.goto("/demo")
    await page.waitForURL("**/today")
    await button("Account").waitFor()

    return read()
  }

  const first = await open()
  assert.ok(first.demo && first.preview && !first.connected)
  const data = first.document
  assert.ok(hasValidReferences(data))
  assert.equal(data.workspaces.length, 6)

  for (const workspace of data.workspaces) {
    const sent = data.reports.filter((r) => r.workspaceId === workspace.id && r.sentAt)
    assert.equal(new Set(sent.map((r) => r.period)).size, 6)
    assert.ok(sent.every((r) => r.snapshot?.reach > 0))

    const chat = data.conversations.find(
      (c) => c.workspaceId === workspace.id && c.followUps?.some((part) => part.direction === "outbound") && c.post
    )

    const post = data.posts.find((p) => p.id === chat?.post && p.workspaceId === workspace.id)
    assert.ok(post?.history.length && post.approvals.length === 2 && post.status === "Published")
    assert.ok(data.metrics.some((m) => m.post === post.id && m.channel === chat.channel && m.reach > 0))
  }

  await capture(page, "01.01-agency")
  const target = data.workspaces.find((w) => w.id !== data.selected)
  await button(target.name).click()
  await expect.poll(async () => (await read()).document.selected).toBe(target.id)
  const reopened = await open()
  assert.equal(reopened.sampleId, first.sampleId)
  assert.equal(reopened.document.selected, target.id)
  assert.deepEqual(
    reopened.document.posts.map((p) => p.id),
    data.posts.map((p) => p.id)
  )
  await button("Account").click()
  await page.getByRole("menuitem", { name: "Return to original sample" }).click()
  await expect.poll(async () => (await read()).preview).toBe(false)
  const original = await read()
  assert.notEqual(original.sampleId, first.sampleId)
  assert.ok(!original.document.workspaces.some((w) => w.id === target.id))
})
