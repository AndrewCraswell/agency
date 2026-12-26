import { mkdir, writeFile } from "node:fs/promises"
import { request } from "node:http"
import path from "node:path"
import { expect, it, onTestFinished } from "vite-plus/test"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { readSiteFile, serveSite } from "./siteServer.ts"

async function startSite() {
  const directory = await createTemporaryFolder()
  await mkdir(path.join(directory, "site"))
  await writeFile(path.join(directory, "secret.txt"), "secret")
  await writeFile(path.join(directory, "site", "index.html"), "<h1>Home</h1>")
  await writeFile(path.join(directory, "site", "my file.js"), "run()")

  const server = await serveSite((file) => readSiteFile(path.join(directory, "site"), file), {
    "/extra/tool.js": Buffer.from("tool()")
  })

  onTestFinished(() => server.close())

  return server
}

/** Sends a path exactly as written. `fetch` would tidy it first. */
function requestRawPath(url: string, rawPath: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request(url, { path: rawPath }, (response) => {
      response.resume()
      resolve(response.statusCode)
    })
      .once("error", reject)
      .end()
  })
}

it("serves files, the index page, and extra files with the right type", async () => {
  const { url } = await startSite()

  const [home, script, extra] = await Promise.all([
    fetch(`${url}/`),
    fetch(`${url}/my%20file.js?version=1`),
    fetch(`${url}/extra/tool.js`)
  ])

  expect(await home.text()).toBe("<h1>Home</h1>")
  expect(home.headers.get("content-type")).toContain("text/html")
  expect(await script.text()).toBe("run()")
  expect(script.headers.get("content-type")).toContain("text/javascript")
  expect(await extra.text()).toBe("tool()")
})

it.each(["/missing.js", "/../secret.txt", "/%2e%2e/secret.txt", "/..%5Csecret.txt", "/..%2Fsecret.txt", "/%"])(
  "answers %s with 404",
  async (rawPath) => {
    expect(await requestRawPath((await startSite()).url, rawPath)).toBe(404)
  }
)

it("tells which files of the build were asked for since the last time, even when they weren't there", async () => {
  const { url, takeRequestedFiles } = await startSite()
  await Promise.all(["/", "/my%20file.js?version=1", "/extra/tool.js", "/missing.js"].map((file) => fetch(url + file)))

  expect(takeRequestedFiles().toSorted()).toEqual(["", "missing.js", "my file.js"])

  await Promise.all(["/", "/other.js"].map((file) => fetch(url + file)))

  expect(takeRequestedFiles()).toEqual(["other.js"])
})

it.each([
  { change: "keeps every file", files: { "app-a1b2c3d4.js": "one()" }, isSafe: true },
  { change: "drops a file", files: { "other.js": "two()" }, isSafe: true },
  { change: "changes a file but not its name", files: { "app-a1b2c3d4.js": "two()" }, isSafe: false },
  { change: "asks for a file that is gone", files: { "other.js": `import("./app-a1b2c3d4.js")` }, isSafe: false }
])("lets browsers go on: $isSafe, when the next Storybook $change", async ({ files, isSafe }) => {
  const site = await serveSite(async () => Buffer.from("one()"), {}, { isReplacedLater: true })
  onTestFinished(() => site.close())
  await fetch(`${site.url}/app-a1b2c3d4.js`)

  const next = new Map(Object.entries(files).map(([file, content]) => [file, Buffer.from(content)]))

  expect(await site.replaceFiles(next, async () => null)).toBe(isSafe)
})

it.each(["product-thumbnail.png", "chunk-settings.js"])(
  "doesn't let browsers go on without %s, because code can put such a name together",
  async (file) => {
    const site = await serveSite(async () => Buffer.from("content"), {}, { isReplacedLater: true })
    onTestFinished(() => site.close())
    await fetch(`${site.url}/${file}`)

    expect(await site.replaceFiles(new Map([["other.js", Buffer.from("load(kind)")]]), async () => null)).toBe(false)
  }
)

it("serves the next Storybook, and counts the files that browsers already have from the last one", async () => {
  const site = await serveSite(async (file) => Buffer.from(`last ${file}`), {}, { isReplacedLater: true })
  onTestFinished(() => site.close())
  const page = await fetch(`${site.url}/iframe.html`)
  await fetch(`${site.url}/app-a1b2c3d4.js`)

  const next = new Map([
    ["iframe.html", Buffer.from("next page")],
    ["app-a1b2c3d4.js", Buffer.from("last app-a1b2c3d4.js")]
  ])

  // What hardly any page asks for isn't on the list, but it can be read.
  await site.replaceFiles(next, async (file) => next.get(file) ?? Buffer.from(`next ${file}`))

  expect(page.headers.get("cache-control")).toBe("no-store")
  expect(await (await fetch(`${site.url}/iframe.html`)).text()).toBe("next page")
  expect(await (await fetch(`${site.url}/app.js.map`)).text()).toBe("next app.js.map")
  expect(site.takeRequestedFiles()).toEqual(["app-a1b2c3d4.js", "iframe.html", "app.js.map"])
})
