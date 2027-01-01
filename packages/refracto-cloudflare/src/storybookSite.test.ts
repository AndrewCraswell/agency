import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { projectFiles, projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import { ASSETS, manifestKey } from "@better-apps/refracto/adapters/storybookKeys"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { r2Binding } from "./r2Binding.ts"
import { pruneAssets, readAsset } from "./storybookManifest.ts"
import { storybooksIn } from "./storybooksIn.ts"
import { storybookSite } from "./storybookSite.ts"

const SITE = "https://storybooks.example.com"
const DASHBOARD = "https://refracto.example.com"
const RUN = "2026-01-07T12-00-00-000Z"
const OTHER_RUN = "2026-01-08T12-00-00-000Z"

/** Here each run has an address of its own. */
const SITES = "https://*.storybooks.example"
const RUN_SITE = "https://shop-2026-01-07t12-00-00-000z.storybooks.example"
const OTHER_RUN_SITE = "https://shop-2026-01-08t12-00-00-000z.storybooks.example"

const SHOP = { organization: "contoso", project: "shop" }
const RIVAL = { organization: "fabrikam", project: "rival" }

const findProject = async (id: string) => [SHOP, RIVAL].find(({ project }) => project === id) ?? null

/** Publishes a small Storybook for one run of the shop, and opens addresses as a browser does. */
async function openSite(siteUrl = SITE) {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await mkdir(path.join(directory, "assets"))
  await writeFile(path.join(directory, "index.html"), "<!doctype html><title>Shop</title>")
  await writeFile(path.join(directory, "assets", "big button.js"), "export {}")
  const objects = r2Binding(memoryBucket())
  const site = storybookSite({ objects, findProject, dashboardUrl: DASHBOARD, siteUrl, secret: "secret" })
  await storybooksIn(projectObjects(objects, SHOP)).save(RUN, directory)

  const open = (url: string, cookie = "", headers = {}) =>
    site.answer(new Request(new URL(url, siteUrl), { headers: { cookie, ...headers } }))

  return {
    open,
    site,
    letIn: site.forProject(SHOP).letIn,
    /** Follows the link of a project's dashboard, and returns the cookie that the browser keeps. */
    async enter(this: void, runId: string, place = SHOP) {
      const response = await open(await site.forProject(place).letIn(runId, "?path=/story/button--primary"))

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
  await storybooksIn(objects).save(RUN, directory)

  expect(await readAsset(objects, RUN, "linked/secret.txt")).toBeNull()
  expect(await objects.list(ASSETS, 10)).toHaveLength(1)
})

it("leaves out Storybook's list of the project's source files", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await writeFile(path.join(directory, "index.html"), "")
  await writeFile(path.join(directory, "preview-stats.json"), "{}")

  const objects = r2Binding(memoryBucket())
  await storybooksIn(objects).save(RUN, directory)

  expect(await readAsset(objects, RUN, "preview-stats.json")).toBeNull()
  expect(await objects.list(ASSETS, 10)).toHaveLength(1)
})

it("publishes only distinct new bytes, restores missing assets and protects other previews during cleanup", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  const objects = r2Binding(memoryBucket())
  const write = vi.spyOn(objects, "write")
  const site = storybooksIn(objects)
  await writeFile(path.join(directory, "index.html"), "one")
  await writeFile(path.join(directory, "file.js"), "shared")
  await writeFile(path.join(directory, "copy.js"), "shared")
  await site.save(RUN, directory, 1)
  expect(write.mock.calls.filter(([key]) => key.startsWith(ASSETS))).toHaveLength(2)
  write.mockClear()
  await site.save(OTHER_RUN, directory, 2)
  expect(write.mock.calls.map(([key]) => key)).toEqual([manifestKey(OTHER_RUN), `published-storybooks/2/${OTHER_RUN}`])
  await writeFile(path.join(directory, "index.html"), "two")
  const next = "2026-01-09T12-00-00-000Z"
  await site.save(next, directory, 1)
  expect(await readAsset(objects, RUN, "file.js")).toBeNull()
  expect(await objects.list(ASSETS, 10)).toHaveLength(3)
  await pruneAssets(objects, async () => true)
  expect(await objects.list(ASSETS, 10)).toHaveLength(3)
  await objects.delete([manifestKey(OTHER_RUN)])
  await pruneAssets(objects, async () => false)
  expect(await objects.list(ASSETS, 10)).toHaveLength(3)
  await pruneAssets(objects, async () => true)
  expect(await objects.list(ASSETS, 10)).toHaveLength(2)
  expect(new TextDecoder().decode((await readAsset(objects, next, "copy.js"))?.bytes)).toBe("shared")
  await objects.delete((await objects.list(ASSETS, 10)).map(({ key }) => key))
  await site.save("new", directory)
  expect(await objects.list(ASSETS, 10)).toHaveLength(2)
})

it("keeps one complete deployment per PR even after failed and out-of-order uploads", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  const objects = projectFiles(r2Binding(memoryBucket()), SHOP)
  const site = storybooksIn(objects)
  await writeFile(path.join(directory, "index.html"), "ready")
  await writeFile(path.join(directory, "asset.js"), "export {}")
  await site.save("run-2", directory, 7)
  await site.save("run-3", directory, 8)

  const broken = storybooksIn({
    ...objects,
    write: async () => {
      throw new Error("Stopped")
    }
  })

  await expect(broken.save("run-4", directory, 7)).rejects.toThrow("Stopped")
  expect(await site.has("run-2")).toBe(true)
  await site.save("run-10", directory, 7)
  expect(await site.save("run-9", directory, 7)).toBe("superseded")
  expect(await objects.list("storybooks/run-2/", 10)).toEqual([])
  expect(await objects.list("storybooks/run-9/", 10)).toEqual([])
  expect(await site.has("run-10")).toBe(true)
  expect(await site.has("run-3")).toBe(true)
})

it("has no Storybook when only a part of it arrived", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await writeFile(path.join(directory, "broken.js"), "")
  const objects = r2Binding(memoryBucket())
  const publish = (store: ObjectStore) => storybooksIn(store).save(RUN, directory)

  await expect(publish(objects)).rejects.toThrow("it has no index.html")

  await writeFile(path.join(directory, "index.html"), "")

  const failing: ObjectStore = {
    ...objects,
    write: (name, ...rest) =>
      name.startsWith(ASSETS) ? Promise.reject(new Error("R2 is busy.")) : objects.write(name, ...rest)
  }

  await expect(publish(failing)).rejects.toThrow("R2 is busy.")
  expect(await storybooksIn(objects).has(RUN)).toBe(false)

  await publish(objects)
  expect(await storybooksIn(objects).has(RUN)).toBe(true)
})

it("refuses a Storybook that is far too large", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true }))
  await writeFile(path.join(directory, "index.html"), "")
  await writeFile(path.join(directory, "video.mp4"), "")
  await truncate(path.join(directory, "video.mp4"), 500_000_001)
  const objects = r2Binding(memoryBucket())

  await expect(storybooksIn(objects).save(RUN, directory)).rejects.toThrow("too large")
  expect(await objects.list("", 10)).toEqual([])
})

it("shows a run's Storybook to someone the dashboard let in", async () => {
  const { enter, open } = await openSite()
  const { cookie, location } = await enter(RUN)
  const page = await open(`/shop/${RUN}/`, cookie)
  const script = await open(`/shop/${RUN}/assets/big button.js`, cookie)

  // The pass is gone from the address, so that sharing the address shares nothing else.
  expect(location).toBe(`${SITE}/shop/${RUN}/?path=%2Fstory%2Fbutton--primary`)
  expect([page.status, page.headers.get("content-type")]).toEqual([200, "text/html; charset=utf-8"])
  expect(await page.text()).toContain("<title>Shop</title>")
  expect([script.status, script.headers.get("content-type")]).toEqual([200, "text/javascript; charset=utf-8"])
  expect((await open(`/shop/${RUN}/missing.js`, cookie)).status).toBe(404)
  expect((await open("/")).status).toBe(404)
})

it("sends everyone else to the dashboard", async () => {
  const { enter, letIn, open } = await openSite()
  const { cookie } = await enter(OTHER_RUN)
  const expired = await letIn(RUN, "")
  const [, endsAt] = /refracto-pass=(\d+)/.exec(expired)!
  const later = expired.replace(endsAt!, String(Number(endsAt) + 1))
  const sentTo = async (url: string, withCookie?: string) => (await open(url, withCookie)).headers.get("location")

  expect(await sentTo(`/shop/${RUN}/index.html?a=1`)).toBe(
    `${DASHBOARD}/projects/shop/storybooks/${RUN}/index.html?a=1`
  )
  // A pass for another run, one that someone made last longer, and one that is over.
  expect(await sentTo(`/shop/${RUN}/`, cookie)).toBe(`${DASHBOARD}/projects/shop/storybooks/${RUN}/`)
  expect(await sentTo(later)).toBe(`${DASHBOARD}/projects/shop/storybooks/${RUN}/`)
  vi.useFakeTimers({ now: Date.now() + 8 * 60 * 60_000 })
  onTestFinished(() => void vi.useRealTimers())
  expect(await sentTo(expired)).toBe(`${DASHBOARD}/projects/shop/storybooks/${RUN}/`)
})

it("finds a file at the root of the site in the Storybook that asks for it", async () => {
  const { open } = await openSite()
  const picture = await open("/pictures/logo.png?v=2", "", { referer: `${SITE}/shop/${RUN}/iframe.html` })

  expect(picture.headers.get("location")).toBe(`${SITE}/shop/${RUN}/pictures/logo.png?v=2`)
  expect((await open("/pictures/logo.png")).status).toBe(404)
})

it("doesn't send the files of a page to the sign-in", async () => {
  const { open } = await openSite()

  expect((await open(`/shop/${RUN}/assets/a.js`, "", { "sec-fetch-mode": "cors" })).status).toBe(401)
})

it.each([
  `${DASHBOARD}/storybook`,
  // The pages of a run could set cookies for the dashboard here.
  "https://*.example.com"
])("refuses to show Storybooks at %s, next to the dashboard", (siteUrl) => {
  const objects = r2Binding(memoryBucket())

  expect(() => storybookSite({ objects, findProject, dashboardUrl: DASHBOARD, siteUrl, secret: "a" })).toThrow(
    "another address"
  )
})

it("can give each run an address of its own", async () => {
  const { enter, open } = await openSite(SITES)
  const { cookie, location } = await enter(RUN)
  const page = await open(`${RUN_SITE}/`, cookie)

  expect(location).toBe(`${RUN_SITE}/?path=%2Fstory%2Fbutton--primary`)
  expect(cookie).toMatch(/^__Host-/)
  expect(await page.text()).toContain("<title>Shop</title>")
  // The files at the root of the site are the run's own.
  expect((await open(`${RUN_SITE}/assets/big button.js`, cookie)).status).toBe(200)
  expect((await open("https://shop.storybooks.example/", cookie)).status).toBe(404)
})

it("keeps the code of one run away from the others", async () => {
  const { enter, open } = await openSite(SITES)
  const { cookie } = await enter(RUN)
  const page = await open(`${RUN_SITE}/`, cookie)

  // The cookie of one run doesn't open another one.
  expect((await open(`${OTHER_RUN_SITE}/index.html?a=1`, cookie)).headers.get("location")).toBe(
    `${DASHBOARD}/projects/shop/storybooks/${OTHER_RUN}/index.html?a=1`
  )
  expect(Object.fromEntries(page.headers)).toMatchObject({
    "content-security-policy": "frame-ancestors 'self'",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin"
  })
})

it.each([
  [SITE, `${SITE}/shop/${RUN}//evil.example/`],
  [SITES, `${RUN_SITE}//evil.example/`]
])("never sends a pass to an address from a link (%s)", async (siteUrl, address) => {
  const { letIn } = await openSite(siteUrl)

  expect(await letIn(RUN, "/evil.example/")).toContain(`${address}?refracto-pass=`)
})

describe.each([
  ["on a shared address", SITE, (project: string) => `${SITE}/${project}/${RUN}/`],
  [
    "when each run has its own",
    SITES,
    (project: string) => `https://${project}-${RUN.toLowerCase()}.storybooks.example/`
  ]
])("two organizations with a run of the same ID, %s", (_name, siteUrl, addressIn) => {
  it("never opens one organization's Storybook with a pass from the other", async () => {
    const { enter, open, site } = await openSite(siteUrl)
    const { cookie } = await enter(RUN, RIVAL)
    const pass = new URL(await site.forProject(RIVAL).letIn(RUN, "")).search
    const sentAway = `${DASHBOARD}/projects/shop/storybooks/${RUN}/`

    expect((await open(addressIn("shop"), cookie)).headers.get("location")).toBe(sentAway)
    expect((await open(`${addressIn("shop")}${pass}`)).headers.get("location")).toBe(sentAway)
    // The pass is right for the organization's own address, where there is no Storybook.
    expect((await open(addressIn("rival"), cookie)).status).toBe(404)
  })

  it("only finds a Storybook in the project that it belongs to", async () => {
    const { site } = await openSite(siteUrl)

    expect(await site.forProject(SHOP).has(RUN)).toBe(true)
    expect(await site.forProject(RIVAL).has(RUN)).toBe(false)
  })

  it("answers strangers the same, whether there is such a project or not", async () => {
    const { open } = await openSite(siteUrl)
    const [real, unknown] = await Promise.all([open(addressIn("shop")), open(addressIn("nobody"))])

    expect(real.status).toBe(302)
    expect(unknown.status).toBe(302)
    expect(unknown.headers.get("location")).toBe(real.headers.get("location")?.replace("/shop/", "/nobody/"))
  })
})
