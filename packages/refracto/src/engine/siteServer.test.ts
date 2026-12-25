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
