import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { expect, it, onTestFinished, vi } from "vitest"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { r2Binding } from "./r2Binding.ts"
import { storybooksIn } from "./storybooksIn.ts"
import { storybookSite } from "./storybookSite.ts"

const SITE = "https://storybooks.example.com"
const DASHBOARD = "https://refracto.example.com"
const RUN = "2026-01-07T12-00-00-000Z"
const OTHER_RUN = "2026-01-08T12-00-00-000Z"

/** Publishes a small Storybook for one run of the shop, and opens addresses as a browser does. */
async function openSite() {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await mkdir(path.join(directory, "assets"))
  await writeFile(path.join(directory, "index.html"), "<!doctype html><title>Shop</title>")
  await writeFile(path.join(directory, "assets", "big button.js"), "export {}")
  const objects = r2Binding(memoryBucket())
  const site = storybookSite({ objects, project: "shop", dashboardUrl: DASHBOARD, siteUrl: SITE, secret: "secret" })
  await storybooksIn(objects, "shop").save(RUN, directory)
  const open = (url: string, cookie = "", headers = {}) =>
    site.answer(new Request(new URL(url, SITE), { headers: { cookie, ...headers } }))

  return {
    open,
    letIn: site.letIn,
    /** Follows the dashboard's link, and returns the cookie that the browser keeps. */
    async enter(runId: string) {
      const response = await open(await site.letIn(runId, "?path=/story/button--primary"))

      return { cookie: response.headers.get("set-cookie")!.split(";")[0]!, location: response.headers.get("location") }
    }
  }
}

it("leaves out links, because they could point to any file on the computer that publishes", async () => {
  const [directory, elsewhere] = await Promise.all([
    mkdtemp(path.join(tmpdir(), "refracto-")),
    mkdtemp(path.join(tmpdir(), "refracto-"))
  ])
  onTestFinished(() => rm(directory, { recursive: true }))
  onTestFinished(() => rm(elsewhere, { recursive: true }))
  await writeFile(path.join(directory, "index.html"), "")
  await writeFile(path.join(elsewhere, "secret.txt"), "")
  // Windows lets everyone make this kind of link. Other systems ignore the kind.
  await symlink(elsewhere, path.join(directory, "linked"), "junction")

  const objects = r2Binding(memoryBucket())
  await storybooksIn(objects, "shop").save(RUN, directory)

  expect((await objects.list("", 10)).map(({ key }) => key)).toEqual([`projects/shop/storybooks/${RUN}/index.html`])
})

it("leaves out Storybook's list of the project's source files", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await writeFile(path.join(directory, "index.html"), "")
  await writeFile(path.join(directory, "preview-stats.json"), "{}")

  const objects = r2Binding(memoryBucket())
  await storybooksIn(objects, "shop").save(RUN, directory)

  expect((await objects.list("", 10)).map(({ key }) => key)).toEqual([`projects/shop/storybooks/${RUN}/index.html`])
})

it("has no Storybook when only a part of it arrived", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await writeFile(path.join(directory, "broken.js"), "")
  const objects = r2Binding(memoryBucket())
  const site = storybookSite({ objects, project: "shop", dashboardUrl: DASHBOARD, siteUrl: SITE, secret: "secret" })
  const publish = (store: ObjectStore) => storybooksIn(store, "shop").save(RUN, directory)

  await expect(publish(objects)).rejects.toThrow("it has no index.html")

  await writeFile(path.join(directory, "index.html"), "")
  const failing: ObjectStore = {
    ...objects,
    write: (name, ...rest) =>
      name.endsWith("broken.js") ? Promise.reject(new Error("R2 is busy.")) : objects.write(name, ...rest)
  }

  await expect(publish(failing)).rejects.toThrow("R2 is busy.")
  expect(await site.has(RUN)).toBe(false)

  await publish(objects)
  expect(await site.has(RUN)).toBe(true)
  expect(await storybooksIn(objects, "shop").has(RUN)).toBe(true)
})

it("shows a run's Storybook to someone the dashboard let in", async () => {
  const { enter, open } = await openSite()
  const { cookie, location } = await enter(RUN)
  const page = await open(`/${RUN}/`, cookie)
  const script = await open(`/${RUN}/assets/big button.js`, cookie)

  // The pass is gone from the address, so that sharing the address shares nothing else.
  expect(location).toBe(`${SITE}/${RUN}/?path=%2Fstory%2Fbutton--primary`)
  expect([page.status, page.headers.get("content-type")]).toEqual([200, "text/html; charset=utf-8"])
  expect(await page.text()).toContain("<title>Shop</title>")
  expect([script.status, script.headers.get("content-type")]).toEqual([200, "text/javascript; charset=utf-8"])
  expect((await open(`/${RUN}/missing.js`, cookie)).status).toBe(404)
  expect((await open("/")).status).toBe(404)
})

it("sends everyone else to the dashboard", async () => {
  const { enter, letIn, open } = await openSite()
  const { cookie } = await enter(OTHER_RUN)
  const expired = await letIn(RUN, "")
  const [, endsAt] = /refracto-pass=(\d+)/.exec(expired)!
  const later = expired.replace(endsAt!, String(Number(endsAt) + 1))
  const sentTo = async (url: string, withCookie?: string) => (await open(url, withCookie)).headers.get("location")

  expect(await sentTo(`/${RUN}/index.html?a=1`)).toBe(`${DASHBOARD}/storybooks/${RUN}/index.html?a=1`)
  // A pass for another run, one that someone made last longer, and one that is over.
  expect(await sentTo(`/${RUN}/`, cookie)).toBe(`${DASHBOARD}/storybooks/${RUN}/`)
  expect(await sentTo(later)).toBe(`${DASHBOARD}/storybooks/${RUN}/`)
  vi.useFakeTimers({ now: Date.now() + 8 * 60 * 60_000 })
  onTestFinished(() => void vi.useRealTimers())
  expect(await sentTo(expired)).toBe(`${DASHBOARD}/storybooks/${RUN}/`)
})

it("finds a file at the root of the site in the Storybook that asks for it", async () => {
  const { open } = await openSite()
  const picture = await open("/pictures/logo.png?v=2", "", { referer: `${SITE}/${RUN}/iframe.html` })

  expect(picture.headers.get("location")).toBe(`${SITE}/${RUN}/pictures/logo.png?v=2`)
  expect((await open("/pictures/logo.png")).status).toBe(404)
})

it("doesn't send the files of a page to the sign-in", async () => {
  const { open } = await openSite()

  expect((await open(`/${RUN}/assets/a.js`, "", { "sec-fetch-mode": "cors" })).status).toBe(401)
})

it("refuses to share the dashboard's address", () => {
  const objects = r2Binding(memoryBucket())

  expect(() =>
    storybookSite({ objects, project: "shop", dashboardUrl: DASHBOARD, siteUrl: `${DASHBOARD}/storybook`, secret: "a" })
  ).toThrow("another address")
})
