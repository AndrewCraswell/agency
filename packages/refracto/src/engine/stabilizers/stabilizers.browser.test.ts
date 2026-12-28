import type { Page } from "playwright"
import { PNG } from "pngjs"
import { describe, expect, it } from "vite-plus/test"
import type { Stabilizer, StabilizerSettings } from "../../contracts/stabilizer.ts"
import { createProject, outcomeOf } from "../../fixtures/fakeProject.ts"
import { openStories } from "../../fixtures/openStories.ts"
import type { StoryCapture } from "../storyPage.ts"
import { listStabilizers } from "./list.ts"

/** What a story shows in its picture, or what is left of it on the page afterward. */
type Observation = number[] | (string | boolean)[] | string | number | boolean | null | Observation[]

declare global {
  var seen: Observation
  var calls: (boolean | string)[]
  var isReady: boolean
}

type Look = (page: Page, taken: StoryCapture) => Observation | Promise<Observation>

interface Check {
  story: string
  look: Look
  expected: unknown
}

const white = [255, 255, 255]
const lime = [0, 255, 0]

function colorAt(x: number, y: number): Look {
  return (_page, { image }) => {
    const { data, width } = PNG.sync.read(Buffer.from(image ?? new Uint8Array()))
    const start = (y * width + x) * 4

    return [...data.subarray(start, start + 3)]
  }
}

/** Reads what the story kept in `seen`. */
const readSeen: Look = (page) => page.evaluate(() => globalThis.seen)

const see = (script: string) => `globalThis.seen = (() => {${script}})()`

const checks = new Map(
  Object.entries({
    dates: {
      story: see(
        `return [new Date().toISOString(), Date().slice(0, 15), Date.now() - Date.UTC(2026, 0, 1, 12) < 60_000]`
      ),
      look: readSeen,
      expected: ["2026-01-01T12:00:00.000Z", "Thu Jan 01 2026", true]
    },
    randomness: {
      story: see(`return [Math.random(), Math.random()].map((number) => number.toFixed(6))`),
      look: readSeen,
      expected: ["0.000008", "0.131538"]
    },
    ids: {
      story: see(`return crypto.randomUUID()`),
      look: readSeen,
      expected: "0021c175-8838-4cad-adef-6284d4080d87"
    },
    contentVisibility: {
      // From the top: a block that sticks out of its section, which cuts it off, one inside a closed shadow root, one that
      // the story hides from the start, one that it hides as soon as the browser leaves it out, and one that it hides later.
      // A fake clock doesn't get to the next frame in between.
      story: `
      const { requestAnimationFrame } = window
      window.requestAnimationFrame = () => 0
      document.body.style.margin = 0
      const block = (visibility) => "<section style='height: 50px' class='" + visibility + "'><div style='height: 100px; background: lime'></div></section>"
      const style = "<style>.auto { content-visibility: auto } .hidden { content-visibility: hidden }</style>"
      root.innerHTML = style + "<div style='height: 4000px'></div>" + block("auto") + "<div style='height: 100px'></div><article></article>" + block("hidden") + block("auto") + block("auto")
      const shadow = root.querySelector("article").attachShadow({ mode: "closed" })
      shadow.innerHTML = style + block("auto")
      shadow.adoptedStyleSheets = []
      const [soon, later] = [...root.children].slice(-2)
      soon.addEventListener("contentvisibilityautostatechange", () => { soon.className = "hidden" })
      await pause(300)
      later.className = "hidden"
      window.requestAnimationFrame = requestAnimationFrame`,
      look: (page, taken) =>
        Promise.all([4020, 4070, 4170, 4220, 4270, 4320].map(async (y) => colorAt(20, y)(page, taken))),
      expected: [lime, white, lime, white, white, white]
    },
    timers: {
      // Close to the longest that it waits for, so that a busy computer has its picture before that when it is off.
      story: `setTimeout(() => { document.body.style.background = "lime" }, 900)`,
      look: colorAt(20, 20),
      expected: lime
    },
    canvases: {
      // Long enough that a busy computer has its picture before the end when it is off.
      story: `
      document.body.style.margin = 0
      root.innerHTML = "<canvas width='100' height='100'></canvas>"
      const context = root.firstChild.getContext("2d")
      const start = performance.now()
      const draw = () => {
        const isOver = performance.now() - start > 2000
        context.fillStyle = isOver ? "lime" : "red"
        context.fillRect(0, 0, 100, 100)
        if (!isOver) requestAnimationFrame(draw)
      }
      draw()`,
      look: colorAt(20, 20),
      expected: lime
    },
    animations: {
      story: `
      document.body.style.margin = 0
      root.innerHTML = "<style>@keyframes paint { from { background: red } to { background: lime } }</style><div style='height: 90px; animation: paint 60s both'></div>"`,
      look: colorAt(20, 20),
      expected: lime
    },
    fonts: {
      // Refracto waits for requests anyway. A font is ready only later, once the browser has read the file.
      story: `
      Object.defineProperty(document.fonts, "ready", {
        get: () => new Promise((resolve) => setTimeout(() => {
          document.body.style.background = "lime"
          resolve()
        }, 500))
      })`,
      look: colorAt(20, 20),
      expected: lime
    },
    images: {
      story: `
      root.innerHTML = "<div style='height: 4000px'></div><img alt='' loading='lazy'>"
      const image = root.lastChild
      image.src = "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'/>")
      ${see(`return getComputedStyle(image).objectPosition`)}`,
      look: async (page, taken) => [
        await readSeen(page, taken),
        await page
          .locator("img")
          .evaluate((image: HTMLImageElement) => [getComputedStyle(image).objectPosition, image.loading])
      ],
      expected: ["-100000px 0px", ["50% 50%", "eager"]]
    },
    videos: {
      story: `
      document.body.style.margin = 0
      root.innerHTML = "<video width='320' height='180' style='display: block' src='missing.webm'></video>"`,
      look: colorAt(20, 20),
      expected: [230, 230, 230]
    },
    textCursor: {
      // The cursor blinks, but it always shows right after the field gets focus.
      story: `
      document.body.style.margin = 0
      root.innerHTML = "<input style='all: unset; display: block; width: 300px; font-size: 100px; caret-color: red'>"
      root.firstChild.focus()
      setInterval(() => { root.firstChild.blur(); root.firstChild.focus() }, 50)`,
      look: colorAt(0, 60),
      expected: white
    },
    redraw: {
      story: `
      globalThis.seen = 0
      const look = () => {
        globalThis.seen ||= Number(getComputedStyle(root).caretColor === "rgba(0, 0, 0, 0)")
        requestAnimationFrame(look)
      }
      look()`,
      look: async (page, taken) => [
        await readSeen(page, taken),
        await page.evaluate(() => getComputedStyle(document.body).caretColor)
      ],
      expected: [1, "rgb(0, 0, 0)"]
    }
  } satisfies Record<string, Check>)
)

const builtIn = Object.keys(listStabilizers())

const allOff = Object.fromEntries(builtIn.map((name): [string, false] => [name, false]))

/** Every built-in stabilizer but this one is off. */
function only(name: string): StabilizerSettings {
  const { [name]: _on, ...others } = allOff

  return others
}

async function captureWith(stabilizers: StabilizerSettings, { story, look }: Check) {
  const { page, capture } = await openStories({ story }, { stabilizers })
  const taken = await capture("story")
  expect(taken).toMatchObject({ status: "captured" })

  return look(page, taken)
}

describe("the built-in stabilizers", () => {
  it.each(builtIn)("has %s, which works on its own and can be turned off", async (name) => {
    const check = checks.get(name)!
    const [alone, without] = await Promise.all([captureWith(only(name), check), captureWith({ [name]: false }, check)])

    expect(alone).toEqual(check.expected)
    expect(without).not.toEqual(check.expected)
  })
})

describe("the clock", () => {
  it("stands still until the story is drawn, because made-up data can start from it", async () => {
    const { page, capture } = await openStories(
      {
        story: `await pause(50)
globalThis.seen.push(new Date().getTime())
setTimeout(() => globalThis.seen.push(Date.now() - globalThis.seen[0] >= 40), 200)`
      },
      {
        startMs: 300,
        stabilizers: {
          loadingCode: {
            beforePage() {
              const times: Observation[] = []
              const look = () => times.push(new Date().getTime())
              globalThis.seen = times
              look()
              setTimeout(look, 100)
            }
          }
        }
      }
    )

    expect(await capture("story")).toMatchObject({ status: "captured" })
    const noon = Date.UTC(2026, 0, 1, 12)
    expect(await page.evaluate(() => globalThis.seen)).toEqual([noon + 1, noon + 1, noon + 1, true])
  })

  /** Waits for the time to pass the way a script does that has nothing else to do. */
  function waitInLoop() {
    const end = Date.now() + 50

    while (Date.now() < end) {
      // Nothing else to do.
    }

    globalThis.seen = "went on"
  }

  /** Looks at the clock now and then, in a page that has been loading for almost ten seconds. */
  function waitWithPauses() {
    const measure = performance.now.bind(performance)
    performance.now = () => measure() + 9900
    const end = Date.now() + 50

    const look = () => {
      if (Date.now() < end) {
        setTimeout(look, 10)
      } else {
        globalThis.seen = "went on"
      }
    }

    look()
  }

  it.each([
    ["in a loop", waitInLoop],
    ["with pauses", waitWithPauses]
  ])("starts early for code that waits %s for the time to pass", async (_name, beforePage) => {
    const { page, capture } = await openStories(
      // By now, the clock runs anyway.
      { story: `globalThis.seen = [globalThis.seen ?? "still waits"]` },
      { startMs: 1500, stabilizers: { loadingCode: { beforePage } } }
    )

    expect(await capture("story")).toMatchObject({ status: "captured" })
    expect(await page.evaluate(() => globalThis.seen)).toEqual(["went on"])
  })
})

describe("a project's own stabilizer", () => {
  it("runs in the moments it has, after the built-in ones, with its own changes in the picture", async () => {
    const { page, capture } = await openStories(
      {
        chart: `document.body.style.margin = 0; root.innerHTML = "<time>12:00</time><div style='height: 90px'></div>"`
      },
      {
        stabilizers: {
          chart: {
            beforePage() {
              Reflect.set(globalThis, "calls", [new Date().toISOString()])
            },
            async whenFinished() {
              await new Promise((resolve) => setTimeout(resolve, 20))
              Reflect.set(globalThis, "isReady", true)
            },
            beforePicture: () => {
              globalThis.calls.push(globalThis.isReady)
              document.querySelector("time")?.remove()
              document.querySelector("div")?.style.setProperty("background", "lime")
            }
          }
        }
      }
    )

    const taken = await capture("chart")

    expect(colorAt(5, 5)(page, taken)).toEqual(lime)
    // A second entry of `true` would mean that Refracto took its changes for the story's own, and drew the page again.
    expect(await page.evaluate(() => globalThis.calls)).toEqual(["2026-01-01T12:00:00.000Z", true])
  })

  it.each([
    [
      "before the page",
      {
        beforePage() {
          throw new Error("No clock")
        }
      }
    ],
    ["later", { beforePicture: () => Promise.reject(new Error("No clock")) }]
  ])("is named when it fails %s", async (_moment, clock) => {
    const { capture } = await openStories({ story: "" }, { stabilizers: { clock } })

    await expect(capture("story")).rejects.toThrow(`The stabilizer "clock" failed: No clock`)
  })

  it("is named when it never finishes", async () => {
    const { capture } = await openStories(
      { story: "" },
      { timeoutMs: 1500, stabilizers: { map: { whenFinished: () => new Promise(() => undefined) } } }
    )

    expect(await capture("story")).toMatchObject({
      status: "failed",
      reason: "timeout",
      message: `The stabilizer "map" didn't finish within 1.5 seconds.`
    })
  })

  it("is named when it never gets the page ready for its picture", async () => {
    const { capture } = await openStories(
      { story: "" },
      { timeoutMs: 1500, stabilizers: { map: { beforePicture: () => new Promise(() => undefined) } } }
    )

    await expect(capture("story")).rejects.toThrow(`The stabilizer "map" didn't finish within 1.5 seconds.`)
  })

  describe("that never finishes before an accessibility check", () => {
    const waits: Stabilizer = {
      beforeAccessibilityCheck: () => (document.querySelector("canvas") ? new Promise(() => undefined) : undefined)
    }

    const loops: Stabilizer = {
      beforeAccessibilityCheck() {
        while (document.querySelector("canvas")) {
          // The page can't do anything else in the meantime, not even answer.
        }
      }
    }

    const unfinished = `The stabilizer "map" didn't finish within 3 seconds.`

    it.each([
      ["when Refracto looks for an earlier result", waits, {}, unfinished],
      ["when Refracto runs axe right away", waits, { accessibilityCacheDir: null }, unfinished],
      ["in an endless loop", loops, {}, "The story's page stopped responding."]
    ])("fails only that check %s", async (_when, map, options, message) => {
      const project = await createProject()

      const run = await project.run(
        { map: `root.innerHTML = "<canvas></canvas>"`, menu: `root.innerHTML = "<h1>Menu</h1>"` },
        { ...options, stabilizers: { map }, timeoutMs: 3000, workers: 1 }
      )

      expect(outcomeOf(run, "map/default")).toMatchObject({
        status: "captured",
        accessibility: { status: "failed", message }
      })
      expect(outcomeOf(run, "menu/default")).toMatchObject({
        status: "captured",
        accessibility: { status: "checked" }
      })
    })
  })

  it("makes Refracto check accessibility again instead of using an earlier result", async () => {
    const project = await createProject()
    const stories = { story: `root.innerHTML = "<h1>Title</h1>"` }

    const isReused = async (stabilizers: StabilizerSettings) => {
      const outcome = outcomeOf(await project.run(stories, { stabilizers }), "story/default")

      return outcome?.status === "captured" && outcome.accessibility.status === "checked"
        ? outcome.accessibility.reused
        : null
    }

    await project.acceptEverything(await project.run(stories))

    expect(await isReused({})).toBe(true)
    expect(await isReused({ own: { beforePage: () => undefined } })).toBe(false)
  })
})
