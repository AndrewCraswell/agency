import { readFile } from "node:fs/promises"
import { createServer, type RequestListener } from "node:http"
import { PNG } from "pngjs"
import { expect, it, onTestFinished } from "vite-plus/test"
import { createProject, outcomeOf } from "../../fixtures/fakeProject.ts"
import { createFakeStorybook } from "../../fixtures/fakeStorybook.ts"
import { openStories } from "../../fixtures/openStories.ts"
import { hashBytes } from "../../hash.ts"
import { fingerprintPage } from "../pageScripts.ts"
import type { StoryCapture } from "../storyPage.ts"

/**
 * Plain color that changes ten times, from red to green and blue. Only the first frame is red. Chromium can't decode
 * `unsupported.mp4`, which is HEVC.
 */
const files = new URL("../../fixtures/videos/", import.meta.url)

const red = [254, 0, 0]
const lime = [0, 255, 0]
const gray = [230, 230, 230]

const poster = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><rect width='160' height='90' fill='lime'/></svg>`
)}`

/** Shows a video of 320 by 180 pixels, in the corner of the page. */
const show = (attributes: string) =>
  `document.body.style.margin = 0
  root.innerHTML = "<video width='320' height='180' style='display: block' ${attributes}></video>"
  const video = root.firstChild
  const on = (type) => new Promise((resolve) => video.addEventListener(type, resolve, { once: true }));`

/** Runs a script as soon as Refracto draws the story for its picture, which is the worst moment for a video to change. */
const whenDrawn = (script: string) =>
  `const image = root.appendChild(new Image())
  const look = () => {
    if (getComputedStyle(image).objectPosition.startsWith("-")) { requestAnimationFrame(look); return }
    ${script}
  }
  requestAnimationFrame(look)`

/** Runs a script once Refracto has drawn the poster of the video. */
const afterPoster = (script: string) =>
  `const look = () => {
    if (!getComputedStyle(video).objectPosition.startsWith("-")) { requestAnimationFrame(look); return }
    ${script}
  }
  requestAnimationFrame(look)`

/** Starts another website, for files that arrive in their own way. Returns its address. */
async function serve(listener: RequestListener): Promise<string> {
  const server = createServer(listener)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()

  return `http://127.0.0.1:${address instanceof Object ? address?.port : ""}`
}

/** The color of one point of a picture, near the edge of the video and away from its controls and the play icon. */
function colorAt(taken: StoryCapture, x = 20, y = 20): number[] {
  const { data, width } = PNG.sync.read(Buffer.from(taken.image ?? []))
  const start = (y * width + x) * 4

  return [...data.subarray(start, start + 3)]
}

const hashOf = ({ image }: StoryCapture) => image && hashBytes(image)

/** Captures stories in two browsers at once, checks that both pictures are the same to the byte, and returns one. */
async function openTwice(stories: Record<string, string>) {
  const [first, second] = await Promise.all([openStories(stories, { files }), openStories(stories, { files })])

  return async (id: string): Promise<StoryCapture> => {
    const [taken, again] = await Promise.all([first.capture(id), second.capture(id)])
    expect(taken).toMatchObject({ status: "captured" })
    expect({ id, hash: hashOf(again) }).toEqual({ id, hash: hashOf(taken) })

    return taken
  }
}

it("shows a video's poster, else its first frame, else a gray area with a play icon", async () => {
  const cornerPoster = `${show(`src='colors.webm' poster=\\"${poster}\\"`)}
    video.style.objectFit = "none"
    video.style.objectPosition = "0 0"`

  const captureTwice = await openTwice({
    poster: show(`src='colors.webm' poster=\\"${poster}\\"`),
    "poster-autoplay": `${show(`src='colors.webm' autoplay muted poster=\\"${poster}\\"`)} await on("playing"); await pause(150)`,
    // The poster fills only the corner, so it has to be drawn at the same place again.
    "poster-moves-again": `${cornerPoster}; ${afterPoster("video.currentTime = 0.5")}`,
    "poster-new-file": `${cornerPoster}; ${afterPoster("video.src = 'colors.mp4'")}`,
    "poster-without-video": show(`src='missing.webm' controls poster=\\"${poster}\\"`),
    "broken-poster": show("src='colors.webm' poster='missing.png'"),
    webm: show("src='colors.webm'"),
    mp4: show("src='colors.mp4'"),
    waits: show("src='colors.webm' preload='none'"),
    "below-the-fold": `${show("src='colors.webm' loading='lazy'")} video.style.marginTop = "4000px"`,
    missing: show("src='missing.webm' controls"),
    unsupported: show("src='unsupported.mp4' controls"),
    "no-source-works": `${show("controls")} video.innerHTML = "<source src='missing.webm'><source src='unsupported.mp4'>"`
  })

  const expected = {
    poster: lime,
    "poster-autoplay": lime,
    "poster-moves-again": lime,
    "poster-new-file": lime,
    "poster-without-video": lime,
    "broken-poster": red,
    webm: red,
    mp4: red,
    waits: red,
    missing: gray,
    unsupported: gray,
    "no-source-works": gray
  }

  for (const [id, color] of Object.entries(expected)) {
    const taken = await captureTwice(id)

    expect({ id, color: colorAt(taken), content: taken.content }).toEqual({ id, color, content: [0, 0, 320, 180] })
  }

  expect(colorAt(await captureTwice("below-the-fold"), 20, 4020)).toEqual(red)

  const missing = await captureTwice("missing")
  // The left side of the triangle, and its empty middle.
  expect(colorAt(missing, 146, 90)).toEqual([97, 97, 97])
  expect(colorAt(missing, 156, 90)).toEqual(gray)
  // The browser's controls would darken the bottom.
  expect(colorAt(missing, 20, 175)).toEqual(gray)
})

it("draws a video and its controls the same, whatever the video did before", async () => {
  const play = (attributes: string, wait: string) => `${show(`src='colors.webm' controls muted ${attributes}`)} ${wait}`

  const captureTwice = await openTwice({
    rests: play("", ""),
    // The browser fades the controls out after about a second.
    autoplay: play("autoplay", `await on("playing"); await pause(900)`),
    loops: play("autoplay loop", `await on("playing"); await pause(1500)`),
    ended: play("autoplay", `await on("ended")`),
    paused: play("", `await on("loadeddata"); video.currentTime = 1; await on("seeked")`),
    restarts: play("autoplay", `video.addEventListener("pause", () => video.play()); await on("playing")`),
    "plays-late": play("", `setTimeout(() => video.play(), 40)`),
    "plays-while-drawn": play("", whenDrawn("video.currentTime = 0.5; video.play()")),
    "comes-late": `setTimeout(() => { ${play("autoplay", "")} }, 40)`,
    "in-shadow": `document.body.style.margin = 0
        root.attachShadow({ mode: "open" }).innerHTML =
          "<video width='320' height='180' style='display: block' src='colors.webm' controls muted autoplay></video>"
        await pause(300)`
  })

  const rests = await captureTwice("rests")

  expect(colorAt(rests)).toEqual(red)

  for (const id of [
    "autoplay",
    "loops",
    "ended",
    "paused",
    "restarts",
    "plays-late",
    "plays-while-drawn",
    "comes-late",
    "in-shadow"
  ]) {
    expect({ id, hash: hashOf(await captureTwice(id)) }).toEqual({ id, hash: hashOf(rests) })
  }
})

it("shows the first frame of every video on a page that is slow to draw", async () => {
  const [columns, rows, size] = [8, 6, 40]

  // The shadows take the browser longer than a frame, and only come once every video is on the screen. The videos stop at
  // different moments, so that some do so while their last frame is still on its way there.
  const { capture } = await openStories(
    {
      slow: `document.body.style.margin = 0
        root.style.cssText = "width: ${columns * size}px; line-height: 0"
        root.innerHTML = "<video width='${size}' height='${size}' style='object-fit: fill' src='colors.webm' muted loop></video>".repeat(${columns * rows})
        await Promise.all([...root.children].map(async (video, index) => {
          await new Promise((resolve) => video.addEventListener("loadeddata", resolve, { once: true }))
          video.currentTime = index / 50
          await video.play()
        }))
        await pause(300)
        root.style.filter = "drop-shadow(0 0 40px #0001) ".repeat(3)
        await pause(300)`
    },
    { files }
  )

  const taken = await capture("slow")

  const colors = Array.from({ length: columns * rows }, (_, index) =>
    colorAt(taken, ((index % columns) + 0.5) * size, (Math.floor(index / columns) + 0.5) * size)
  )

  expect(colors).toEqual(colors.map(() => red))
})

it("lets a play function start a video and wait for its events", async () => {
  const captureTwice = await openTwice({
    plays: `${show("src='colors.webm' muted")}
        const seen = []
        for (const type of ["play", "playing", "timeupdate", "pause", "ended"]) {
          video.addEventListener(type, () => seen.push(type), { once: true })
        }
        await video.play()
        await on("ended")
        if (seen.join() !== "play,playing,timeupdate,pause,ended" || video.currentTime < 1.1) {
          emit("storyThrewException", new Error(seen.join() + " " + video.currentTime))
        }`
  })

  expect(colorAt(await captureTwice("plays"))).toEqual(red)
})

it("doesn't wait long for a video that never loads, or for all of a long one", async () => {
  // The browser stops reading after the first few megabytes, until someone plays the video.
  const rest = Buffer.alloc(60_000_000)
  rest.writeUInt32BE(rest.length)
  rest.write("free", 4)
  const video = Buffer.concat([await readFile(new URL("colors.mp4", files)), rest])

  const address = await serve((_request, response) => {
    response.writeHead(200, { "content-type": "video/mp4", "content-length": video.length }).end(video)
  })

  const { capture } = await openStories(
    {
      first: show("src='colors.mp4'"),
      long: show(`src='${address}' controls muted autoplay`),
      never: `${show("controls")} video.src = URL.createObjectURL(new MediaSource())`
    },
    { files }
  )

  const time = async (id: string) => {
    const startedAt = performance.now()

    return { color: colorAt(await capture(id)), ms: performance.now() - startedAt }
  }

  // A new browser can need seconds for its first page.
  await capture("first")
  const long = await time("long")
  const never = await time("never")

  expect(long.color).toEqual(red)
  expect(long.ms).toBeLessThan(2500)
  expect(never.color).toEqual(gray)
  expect(never.ms).toBeLessThan(5000)
})

it("keeps the gray area when the video arrives after all", async () => {
  const video = await readFile(new URL("colors.webm", files))
  const waiting: (() => void)[] = []

  const address = await serve((request, response) => {
    if (request.url === "/send") {
      waiting.forEach((send) => send())
      response.end()

      return
    }

    response.writeHead(200, { "content-type": "video/webm", "content-length": video.length }).flushHeaders()
    waiting.push(() => response.end(video))
  })

  const { page, capture } = await openStories({
    late: `${show(`src='${address}'`)} ${whenDrawn(`fetch("${address}/send", { mode: "no-cors" })`)}`
  })

  expect(colorAt(await capture("late"))).toEqual(gray)
  // Otherwise the video came too late to prove anything.
  expect(await page.evaluate(() => document.querySelector("video")?.readyState)).toBe(4)
})

it("checks accessibility on the page as it was, without waiting for a video that can't be played", async () => {
  const stories = {
    broken: show("src='data:video/webm,no' autoplay controls preload='none' loading='lazy'"),
    fine: `root.innerHTML = "<p style='color: #ccc'>Too light</p><video src='data:video/webm,no' autoplay></video>"`
  }

  const { page, capture } = await openStories(stories, { files })
  await capture("broken")
  const held = await page.locator("video").evaluate((video) => video.outerHTML)
  await page.evaluate(fingerprintPage)

  expect(held).toContain("data-refracto-video")
  expect(await page.locator("video").evaluate((video) => video.outerHTML)).toBe(
    `<video width="320" height="180" style="display: block" src="data:video/webm,no" autoplay="" controls="" preload="none" loading="lazy"></video>`
  )
  expect(
    await page.evaluate(() => [...document.adoptedStyleSheets].flatMap((sheet) => [...sheet.cssRules]).length)
  ).toBe(0)

  const project = await createProject()
  const run = await project.run(await createFakeStorybook(stories))
  const outcome = outcomeOf(run, "fine/default")

  expect(run.results.map(({ durationMs }) => durationMs < 8000)).toEqual([true, true])
  expect(outcome?.status === "captured" && outcome.accessibility).toMatchObject({
    status: "checked",
    violations: [{ rule: "color-contrast" }]
  })
})
