import { expect, it } from "vite-plus/test"
import { createProject } from "../fixtures/fakeProject.ts"
import { createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { startHost } from "../fixtures/startHost.ts"
import { summarizeRun } from "./gate.ts"

const drawPicture = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${color}"/></svg>`

it("leaves out stories that share a picture from a website that chooses the file by what the browser accepts", async () => {
  let requests = 0

  const host = await startHost(({ headers }) => {
    requests += 1

    return {
      headers: { "content-type": "image/svg+xml", "cache-control": "max-age=3600", vary: "accept" },
      body: drawPicture(headers.accept?.startsWith("image/") ? "red" : "blue")
    }
  })

  const names = ["one", "two", "three", "four", "five", "six"]
  const project = await createProject()

  const build = await createFakeViteStorybook(
    Object.fromEntries(names.map((name) => [name, `root.innerHTML = "<img src='${host}logo.svg'>${name}"`]))
  )

  const { run, captures } = await project.runInFull(build)
  await project.acceptEverything(run)

  // The browser takes the picture from its cache for the other stories, and then reports only some of its headers.
  expect(requests).toBeLessThan(names.length)
  expect(summarizeRun(await project.run(build, { onlyChangedSince: captures }))).toMatchObject({ notCaptured: 6 })
})

/**
 * Like the one of Mock Service Worker, it answers some requests by itself, passes on all others, and reads what they get.
 * It doesn't read one file, and Chromium doesn't show the content of that one.
 */
const WORKER = `
addEventListener("install", () => skipWaiting())
addEventListener("activate", (event) => event.waitUntil(clients.claim()))
addEventListener("fetch", (event) => event.respondWith(answer(event.request)))
async function answer(request) {
  if (request.url.endsWith("/made-up")) {
    return new Response("made up")
  }
  const response = await fetch(request)
  if (!request.url.endsWith("/unread.svg")) {
    await response.clone().arrayBuffer()
  }
  return response
}`

const START_WORKER = `
const isControlled = new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve))
await navigator.serviceWorker.register("worker.js")
await isControlled`

it("sees behind a service worker which websites a story depends on", async () => {
  let color = "red"
  const asked: (string | undefined)[] = []

  const host = await startHost(({ url }) => {
    asked.push(url)

    return {
      headers: { "content-type": "image/svg+xml", "access-control-allow-origin": "*", "cache-control": "no-store" },
      body: drawPicture(color)
    }
  })

  const project = await createProject()

  const build = await createFakeViteStorybook(
    {
      "made-up": `${START_WORKER}; root.textContent = await (await fetch("${host}made-up")).text()`,
      picture: `${START_WORKER}; root.innerHTML = "<img src='${host}logo.svg'>"`,
      unread: `${START_WORKER}; root.innerHTML = "<img src='${host}unread.svg'>"`,
      read: `${START_WORKER}; root.innerHTML = await (await fetch("${host}read.svg")).text()`
    },
    { files: { "worker.js": WORKER } }
  )

  const { run, captures } = await project.runInFull(build)
  await project.acceptEverything(run)
  expect(asked).not.toContain("/made-up")

  const captureAgain = async () => {
    const { results } = await project.run(build, { onlyChangedSince: captures })

    return results.flatMap(({ storyId, unchangedSince }) => (unchangedSince ? [] : [storyId])).toSorted()
  }

  // A script can read everything about an answer, so nobody can tell whether it would do the same again.
  expect(await captureAgain()).toEqual(["read", "unread"])

  color = "blue"
  expect(await captureAgain()).toEqual(["picture", "read", "unread"])
})
