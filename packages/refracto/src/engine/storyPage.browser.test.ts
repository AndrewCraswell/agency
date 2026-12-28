import { setTimeout } from "node:timers/promises"
import { describe, expect, it } from "vite-plus/test"
import { createProject } from "../fixtures/fakeProject.ts"
import { openStories } from "../fixtures/openStories.ts"
import { startHost } from "../fixtures/startHost.ts"
import { summarizeRun } from "./gate.ts"

describe("repeatable pages", () => {
  /** Keeps the browser busy the way React does: it works in short turns, and only changes the page after the last one. */
  const work = (ms: number, then: string) => `{
    const { port1, port2 } = new MessageChannel()
    const end = performance.now() + ${ms}
    port1.onmessage = () => {
      const turnEnd = performance.now() + 5
      while (performance.now() < turnEnd);
      if (performance.now() < end) { port2.postMessage(null) } else { ${then} }
    }
    port2.postMessage(null)
  }`

  /** Runs a check inside a story. The story fails, with the values, when they differ. */
  const expectInPage = <Expected>(script: string, expected: Expected) => `
    const actual = await (async () => {${script}})()
    if (JSON.stringify(actual) !== ${JSON.stringify(JSON.stringify(expected))}) {
      emit("storyThrewException", new Error(JSON.stringify(actual)))
    }`

  it("fixes the date and randomness, keeps timers working, and clears storage between stories", async () => {
    const project = await createProject()

    const useStorage = expectInPage(
      `
        const databases = (await indexedDB.databases()).length
        const before = [localStorage.length, sessionStorage.length, document.cookie, databases]
        localStorage.setItem("a", "1"); sessionStorage.setItem("a", "1"); document.cookie = "a=1"
        await new Promise((resolve) => { const open = indexedDB.open("a"); open.onsuccess = () => { open.result.close(); resolve() } })
        return before`,
      [0, 0, "", 0]
    )

    const run = await project.run({
      "storage-a": useStorage,
      "storage-b": useStorage,
      "storage-c": useStorage,
      dates: expectInPage(
        `
          const first = new Date()
          await pause(30)
          return [first.toISOString(), new Date().toISOString(), new Date(0).getTime(), first instanceof Date, Date().slice(0, 15)]`,
        ["2026-01-01T12:00:00.000Z", "2026-01-01T12:00:00.000Z", 0, true, "Thu Jan 01 2026"]
      ),
      // Projects look for this name to show something else in their tests than people see.
      "test-runner": expectInPage(`return navigator.userAgent.includes("StorybookTestRunner")`, false),
      // Popular debounce helpers call Date.now() to see how much time has passed. This one runs before the story is drawn.
      debounce: expectInPage(
        `
          const start = Date.now()
          while (Date.now() - start < 20) await pause(5)
          return "called"`,
        "called"
      ),
      // ECharts measures its animations this way, once the story is drawn.
      "measured-date": expectInPage(
        `
          enterPhase("playing")
          const start = new Date()
          await pause(30)
          const later = new Date()
          return [later - start > 20, later.getTime() - start.getTime() > 20, start.getTime() === start.getTime(), later > start]`,
        [true, true, true, true]
      ),
      "copied-date": expectInPage(
        `
          await pause(1100)
          const copies = [new Date(Date.now()), new Date(+new Date()), new Date(new Date())]
          return copies.map((copy) => copy.toISOString())`,
        ["2026-01-01T12:00:00.000Z", "2026-01-01T12:00:00.000Z", "2026-01-01T12:00:00.000Z"]
      ),
      // The page is older than these dates, and they still stay as the story supplied them.
      "supplied-date": expectInPage(
        `
          await pause(1100)
          Date.now()
          const time = Date.UTC(2026, 0, 1, 12, 0, 1)
          const supplied = new Date(time)
          return [supplied.toISOString(), supplied.getTime() === time, new Date(supplied.getTime()).toISOString()]`,
        ["2026-01-01T12:00:01.000Z", true, "2026-01-01T12:00:01.000Z"]
      ),
      "changed-date": expectInPage(
        `
          const date = new Date()
          date.setHours(8)
          return [date.toISOString(), date.getTime() - Date.UTC(2026, 0, 1, 8), new Date(2020, 1).getFullYear()]`,
        ["2026-01-01T08:00:00.000Z", 0, 2020]
      ),
      randomness: expectInPage(`return [Math.random() < 0.0001, Math.random() !== Math.random()]`, [true, true]),
      "generated-ids": expectInPage(`return [crypto.randomUUID(), crypto.randomUUID() !== crypto.randomUUID()]`, [
        "0021c175-8838-4cad-adef-6284d4080d87",
        true
      ]),
      preferences: expectInPage(
        `return [matchMedia("(prefers-reduced-motion: reduce)").matches, navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone]`,
        [true, "en-US", "UTC"]
      )
    })

    expect(
      run.results.flatMap(({ key, outcome }) => (outcome.status === "failed" ? [[key, outcome.message]] : []))
    ).toEqual([])
  })

  it("captures and checks a story that leaves a fake clock on", async () => {
    const project = await createProject()

    const run = await project.run({
      frozen: `
        root.innerHTML = "<img src='data:image/gif;base64,R0lGODlhAQABAAAAACw='><canvas></canvas><video src='missing.webm'></video>"
        for (const name of ["setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback"]) {
          window[name] = () => 1
        }
        performance.now = () => 0
        root.querySelector("canvas").getContext("2d").fillRect(0, 0, 50, 50)`
    })

    expect(run.results[0]?.outcome).toMatchObject({
      status: "captured",
      accessibility: { status: "checked", violations: [{ rule: "image-alt" }] }
    })
  })

  it("waits for animations, late images, and images below the fold", async () => {
    const project = await createProject()

    const stories = {
      animation: `
        root.innerHTML = "<style>@keyframes appear { from { opacity: 0 } }</style><h1 style='animation: appear 5s'>Here</h1>"`,
      images: `
        const svg = "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect width='50' height='50' fill='red'/></svg>")
        root.innerHTML = "<div style='height: 3000px'></div><img alt='' loading='lazy' src=\\"" + svg + "\\">"`
    }

    await project.acceptEverything(await project.run(stories))

    expect(summarizeRun(await project.run(stories))).toMatchObject({ passed: true, unchanged: 2, unstable: 0 })
  })

  it("shows how animations end", async () => {
    const project = await createProject()

    const show = (style: string) => `
      root.innerHTML = "<style>@keyframes paint { from { background: red } to { background: lime } }</style><h1 style='${style}'>Here</h1>"`

    await project.acceptEverything(
      await project.run({
        "keeps-the-end": show("background: lime"),
        backwards: show("background: red"),
        "goes-back": show("background: blue")
      })
    )

    const run = await project.run({
      "keeps-the-end": show("background: blue; animation: paint 5s both"),
      backwards: show("background: blue; animation: paint 5s reverse both"),
      "goes-back": show("background: blue; animation: paint 5s")
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 3, unstable: 0 })
  })

  it("keeps animations that never end from starting", async () => {
    const project = await createProject()

    const show = (style: string) => `
      root.innerHTML = "<style>@keyframes pulse { 50% { opacity: 0 } }</style><h1 style='${style}'>0</h1>"`

    await project.acceptEverything(await project.run({ endless: show("") }))

    const run = await project.run({
      endless: `
        ${show("animation: pulse 20ms infinite")}
        const count = root.lastChild
        count.addEventListener("animationiteration", () => { count.textContent = Number(count.textContent) + 1 })`
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  })

  it("keeps an endless animation at the moment where its story holds it", async () => {
    const project = await createProject()

    const show = (style: string) => `
      root.innerHTML = "<style>@keyframes paint { from, to { background: red } 50% { background: lime } } .held { animation: paint 2s linear infinite; animation-play-state: paused !important; animation-delay: -1s !important }</style><h1 ${style}>Here</h1>"`

    await project.acceptEverything(
      await project.run({ held: show("style='background: lime'"), "held-by-script": show("style='background: red'") })
    )

    const run = await project.run({
      held: show("class='held' style='background: blue'"),
      "held-by-script": `
        ${show("style='background: blue'")}
        root.lastChild.animate([{ background: "red" }, { background: "lime" }], { duration: 2000, iterations: Infinity }).pause()`
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 2, unstable: 0 })
  })

  it("waits for what a component shows after its story has finished", async () => {
    const project = await createProject()
    const show = `root.innerHTML = "<h1 style='width: 300px; height: 60px; background: red'>Loaded</h1>"`
    await project.acceptEverything(await project.run({ late: show, busy: show, "after-animation": show }))

    const run = await project.run({
      late: `setTimeout(() => { ${show} }, 40)`,
      busy: work(400, show),
      "after-animation": `
        root.innerHTML = "<p>Leaving</p>"
        const leave = root.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 5000 })
        leave.onfinish = () => { ${show} }`
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 3, unstable: 0 })
  })

  it("shows the first frame of a picture that moves", async () => {
    const project = await createProject()
    const gif = `data:image/gif;base64,R0lGODlhMgAyAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAAgAAACwAAAAAMgAyAAAIUwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzhz6tzJs6fPn0CDCh1KtKjRhwEBACH5BAECAAEALAAAAAAyADIAgQAA/wAAAAAAAAAAAAhTAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmTKFOqXMmypcuXMGPKnEmzps2bOHPq3Mmzp8+fQIMKHUq0qNGHAQEAIfkEAQIAAQAsAAAAADIAMgCBAP8AAAAAAAAAAAAACFMAAQgcSLCgwYMIEypcyLChw4cQI0qcSLGixYsYM2rcyLGjx48gQ4ocSbKkyZMoU6pcybKly5cwY8qcSbOmzZs4c+rcybOnz59AgwodSrSo0YcBAQAh+QQBAgABACwAAAAAMgAyAIEAAP8AAAAAAAAAAAAIUwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzhz6tzJs6fPn0CDCh1KtKjRhwEBACH5BAECAAEALAAAAAAyADIAgQD/AAAAAAAAAAAAAAhTAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmTKFOqXMmypcuXMGPKnEmzps2bOHPq3Mmzp8+fQIMKHUq0qNGHAQEAIfkEAQIAAQAsAAAAADIAMgCBAAD/AAAAAAAAAAAACFMAAQgcSLCgwYMIEypcyLChw4cQI0qcSLGixYsYM2rcyLGjx48gQ4ocSbKkyZMoU6pcybKly5cwY8qcSbOmzZs4c+rcybOnz59AgwodSrSo0YcBAQA7`

    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect width='50' height='50' fill='red'>
      <animate attributeName='fill' values='red;blue;lime' dur='0.1s' repeatCount='indefinite'/></rect></svg>`

    const show = (color: string) =>
      `root.innerHTML = "<div style='width: 50px; height: 50px; background: ${color}'></div>"`

    await project.acceptEverything(
      await project.run({ gif: show("red"), "gif-background": show("red"), svg: show("red") })
    )

    const run = await project.run({
      gif: `root.innerHTML = "<img alt='' style='display: block' src='${gif}'>"`,
      "gif-background": `root.innerHTML = "<div style='width: 50px; height: 50px; background: url(${gif})'></div>"`,
      svg: `
        root.innerHTML = "<img alt='' style='display: block'>"
        root.firstChild.src = "data:image/svg+xml," + encodeURIComponent(${JSON.stringify(svg)})`
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 3, unstable: 0 })
  })

  it("waits only for the timers of the story, not for those that Storybook started before it", async () => {
    const project = await createProject()
    const show = (count: string) => `root.innerHTML = "<h1>" + ${count} + "</h1>"`

    await project.acceptEverything(await project.run({ before: show("0"), after: show("1") }))

    const startAndCount = `setTimeout(() => {}, 900); ${show("__REFRACTO_TIMERS__.running.size")}`

    const run = await project.run({
      before: `
        const { currentRender } = __STORYBOOK_PREVIEW__
        delete __STORYBOOK_PREVIEW__.currentRender
        ${startAndCount}
        __STORYBOOK_PREVIEW__.currentRender = currentRender`,
      after: startAndCount
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 2, unstable: 0 })
  })

  it("doesn't wait for its own time limit when that is short", async () => {
    const project = await createProject()
    const run = await project.run({ still: `root.innerHTML = "<h1>Still</h1>"` }, { timeoutMs: 1000 })

    expect(run.results.map(({ outcome }) => outcome)).toMatchObject([{ status: "captured" }])
  })

  it("waits until a number has counted up", async () => {
    const project = await createProject()
    const show = `root.innerHTML = "<h1>1000</h1>"`

    await project.acceptEverything(await project.run({ counter: show }))

    const run = await project.run({
      counter: `
        root.innerHTML = "<h1>0</h1>"
        setTimeout(() => {
          const start = performance.now()
          const count = () => {
            const passedMs = Math.min(performance.now() - start, 1500)
            root.firstChild.textContent = Math.round(passedMs / 1.5)
            if (passedMs < 1500) requestAnimationFrame(count)
          }
          count()
        }, 1000)`
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  })

  it("doesn't wait forever for timers that always start the next one", async () => {
    const project = await createProject()
    const show = `root.innerHTML = "<h1>Portland</h1>"`
    await project.acceptEverything(await project.run({ polling: show }))
    const run = await project.run({ polling: `${show}; const poll = () => setTimeout(poll, 20); poll()` })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  })

  it("loads a picture that appears while the page is busy", async () => {
    const project = await createProject()

    // The browser only loads it once someone scrolls near it, or once Refracto asks for it.
    const show = `
      const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect width='50' height='50' fill='red'/></svg>"
      root.innerHTML = "<div style='height: 4000px'></div><img alt='' loading='lazy'>"
      root.lastChild.src = "data:image/svg+xml," + encodeURIComponent(svg)`

    await project.acceptEverything(await project.run({ picture: show }))
    const run = await project.run({ picture: work(400, `${show}; ${work(200, "")}`) })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  })

  it("keeps a message that closes after a while", async () => {
    const project = await createProject()
    const message = `root.innerHTML = "<h1>Saved</h1><span></span>"`

    // Fluent's messages time themselves with an animation that changes nothing. Storybook pauses it after the story.
    const timer = `
      ${message}
      const timer = root.lastChild.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 5000 })
      timer.onfinish = () => { root.innerHTML = "" }`

    await project.acceptEverything(await project.run({ running: message, paused: message }))
    const run = await project.run({ running: timer, paused: `${timer}; timer.pause()` })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 2, unstable: 0 })
  })

  it("places a menu beside a panel that is still sliding in", async () => {
    const project = await createProject()

    // Like Fluent with reduced motion: the panel moves for 1 ms, and the menu is placed once.
    const openMenu = (slideIn: string) => `
      root.innerHTML = "<div style='height: 40px; background: silver'>Panel</div><div style='position: fixed'>Menu</div>"
      const [panel, menu] = root.children
      ${slideIn}
      menu.style.top = panel.getBoundingClientRect().bottom + "px"`

    await project.acceptEverything(await project.run({ menu: openMenu("") }))

    const run = await project.run({
      menu: openMenu(`panel.animate([{ transform: "translateY(-10px)" }, { transform: "none" }], { duration: 1 })`)
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  })

  it("keeps the time, the events, and the end of a story's own animations", async () => {
    const project = await createProject()

    const fade = `const fade = (options) => root.animate([{ opacity: 0 }, { opacity: 1 }], options)
      const end = (animation) => new Promise((resolve) => (animation.onfinish = resolve))`

    const run = await project.run({
      time: expectInPage(
        `${fade}
          const [short, long, endless] = [fade(1), fade(5000), fade({ duration: 1, iterations: Infinity })]
          await end(short)
          return [long.playState, endless.playState]`,
        ["running", "running"]
      ),
      end: expectInPage(
        `${fade}
          const opacities = []
          for (const options of [{}, { direction: "reverse" }, { iterations: 0.5 }, { duration: 4, endDelay: -3 }]) {
            await end(fade({ duration: 1, fill: "forwards", ...options }))
            opacities.push(getComputedStyle(root).opacity)
          }
          return opacities`,
        ["1", "0", "0.5", "0.25"]
      )
    })

    expect(
      run.results.flatMap(({ key, outcome }) => (outcome.status === "failed" ? [[key, outcome.message]] : []))
    ).toEqual([])
  })

  it("draws a picture the same at every size, whichever size loaded first", async () => {
    const project = await createProject()

    // Fine detail, in a picture large enough for the browser to keep shrunken copies of it.
    const show = (order: number[]) => `
      root.replaceChildren()
      const canvas = Object.assign(document.createElement("canvas"), { width: 820, height: 248 })
      const context = canvas.getContext("2d")
      for (let x = 0; x < 820; x += 7) { context.fillStyle = "hsl(" + x + " 80% 40%)"; context.fillRect(x, (x * 13) % 200, 5, 31) }
      const url = URL.createObjectURL(await new Promise((resolve) => canvas.toBlob(resolve)))
      const images = [52, 56, 300].map((width) => Object.assign(new Image(), { width, alt: "", style: "display: block" }))
      root.append(...images)
      for (const index of ${JSON.stringify(order)}) {
        images[index].src = url
        await images[index].decode()
        await pause(50)
      }`

    // Waits until Refracto lets the pictures draw, which is the worst moment for the page to change.
    const whenDrawn = (script: string) => `
      const image = root.appendChild(new Image())
      const look = async () => {
        if (getComputedStyle(image).objectPosition.startsWith("-")) { requestAnimationFrame(look) } else { ${script} }
      }
      requestAnimationFrame(look)`

    await project.acceptEverything(
      await project.run({ a: show([0, 1, 2]), b: show([2, 1, 0]), "while-drawing": show([0, 1, 2]) })
    )

    const run = await project.run({
      a: show([2, 1, 0]),
      b: show([0, 1, 2]),
      "while-drawing": whenDrawn(show([2, 1, 0]))
    })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 3, unstable: 0 })
  })

  it("shows the pictures of a story that failed", async () => {
    const project = await createProject()

    const picture = `
      const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect width='50' height='50' fill='red'/></svg>"
      const image = Object.assign(new Image(), { alt: "", src: "data:image/svg+xml," + encodeURIComponent(svg) })
      root.append(image)
      await image.decode()`

    const run = await project.run({
      passes: picture,
      fails: `${picture}; emit("storyThrewException", new Error("No"))`
    })

    const [failed, captured] = run.results.map(({ outcome }) => outcome)

    expect(captured).toMatchObject({ status: "captured" })
    expect(failed).toMatchObject({ status: "failed" })
    expect(failed?.status === "failed" && failed.image).toBe(
      captured?.status === "captured" && captured.visual.status === "new" && captured.visual.image
    )
  })

  it("fails a story that breaks after it has finished", async () => {
    const project = await createProject()

    const breakAfter = (ms: number) => `
      root.innerHTML = "<h1>Loading</h1>"
      setTimeout(() => {
        root.innerHTML = "<h1>The player is missing.</h1>"
        emit("storyThrewException", new Error("The player is missing."))
      }, ${ms})`

    const run = await project.run({
      soon: breakAfter(0),
      later: breakAfter(400),
      works: "root.innerHTML = '<h1>Works</h1>'"
    })

    const outcomes = Object.fromEntries(run.results.map(({ storyId, outcome }) => [storyId, outcome]))

    const failure = { status: "failed", reason: "render", message: "The player is missing.", image: expect.any(String) }
    expect(outcomes).toMatchObject({ soon: failure, later: failure, works: { status: "captured" } })
  })

  it("captures a page that never stops changing", async () => {
    const project = await createProject()

    const run = await project.run({
      clock: `setInterval(() => { root.dataset.tick = performance.now() }, 5); root.innerHTML = "<h1>Clock</h1>"`
    })

    expect(run.results.map(({ outcome }) => outcome.status)).toEqual(["captured"])
  })
})

it("remembers which other hosts didn't answer", async () => {
  const project = await createProject()

  // Chromium never connects to port 9, so this fails right away on any network.
  const { externalHosts, unreachableHosts } = await project.run({
    image: `root.innerHTML = "<h1>Logo</h1><img alt='' src='http://localhost:9/logo.png'>"`
  })

  expect({ externalHosts, unreachableHosts }).toEqual({
    externalHosts: ["localhost:9"],
    unreachableHosts: ["localhost:9"]
  })
})

it("remembers a host that answered too late only when the file is missing from the picture that counts", async () => {
  /** Never answers the requests with these numbers. */
  const startLateHost = async (late: readonly number[]) => {
    let requests = 0

    return startHost(async () => {
      requests += 1

      return late.includes(requests)
        ? new Promise<never>(() => undefined)
        : {
            headers: { "content-type": "image/svg+xml", "cache-control": "no-store" },
            body: "<svg xmlns='http://www.w3.org/2000/svg'><rect width='99' height='99' fill='red'/></svg>"
          }
    })
  }

  // A new story is captured twice. If the two pictures differ, the second one counts.
  const [first, second, both] = await Promise.all([startLateHost([1]), startLateHost([2]), startLateHost([1, 2])])
  const show = (host: string) => `root.innerHTML = "<p style='background: url(${host}pattern.svg)'>Text</p>"`
  const project = await createProject()

  const { unreachableHosts, results } = await project.run({
    "late-in-both": show(both),
    "late-in-first": show(first),
    "late-in-second": show(second)
  })

  const isUnstable = ({ outcome }: (typeof results)[number]) =>
    outcome.status === "captured" ? outcome.visual.unstable : null

  expect(Object.fromEntries(results.map((result) => [result.storyId, isUnstable(result)]))).toEqual({
    "late-in-both": false,
    "late-in-first": true,
    "late-in-second": true
  })
  expect(unreachableHosts).toEqual([both, second].map((url) => new URL(url).host).toSorted())
})

it("notes which other hosts still hadn't answered when the picture was taken", async () => {
  const neverAnswer = async () => new Promise<never>(() => undefined)
  const pictures = await startHost(neverAnswer)
  const data = await startHost(neverAnswer)
  const statistics = await startHost(neverAnswer)

  const slow = await startHost(async () => {
    await setTimeout(4000)

    return { headers: { "content-type": "image/svg+xml" }, body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }
  })

  // One of its requests is always open, but none of them for long. Chromium would queue requests for the same address.
  const polled = await startHost(async () => {
    await setTimeout(500)

    return { headers: { "access-control-allow-origin": "*" } }
  })

  const { capture } = await openStories({
    story: `
      let page = 0
      setInterval(() => fetch("${polled}messages?page=" + (page += 1)), 200)
      root.innerHTML = "<p style='background: url(${pictures}pattern.png)'>A</p><p style='background: url(${slow}logo.svg)'>B</p>"
      void fetch("${data}prices.json")
      navigator.sendBeacon("${statistics}visit")
      new EventSource("${statistics}news")`
  })

  const { status, lateHosts } = await capture("story")

  expect(status).toBe("captured")
  expect(lateHosts.toSorted()).toEqual([pictures, data].map((url) => new URL(url).host).toSorted())
})

it("says that a story left its page, even when it left before Refracto started to wait", async () => {
  const { page, capture } = await openStories(
    { leaves: `location.href = "about:blank"; await pause(60_000)` },
    { timeoutMs: 1500 }
  )

  const evaluate = page.evaluate.bind(page)
  page.evaluate = async (...args: Parameters<typeof evaluate>) => {
    await page.waitForURL("about:blank")

    return evaluate(...args)
  }

  await expect(capture("leaves")).rejects.toThrow("The story left or reloaded its page.")
})

it("waits for a story to settle, but not forever", async () => {
  const { capture } = await openStories({
    found: `root.innerHTML = "<h1>Found</h1>"`,
    searches: `
        root.innerHTML = "<h1>Searching</h1>"
        setTimeout(async () => {
          await fetch("index.json")
          setTimeout(() => (root.innerHTML = "<h1>Found</h1>"), 300)
        }, 300)`,
    counts: `setInterval(() => (root.innerHTML = "<h1>" + performance.now() + "</h1>"), 50)`
  })

  const found = await capture("found")

  expect(await capture("searches", { settle: true })).toEqual(found)
  expect(await capture("counts", { settle: true })).toMatchObject({ status: "captured" })
})

it("counts the time of a page's first story from when the code of the whole Storybook has started", async () => {
  const stories = {
    starts: `root.innerHTML = "<h1>Started</h1>"`,
    hangs: `await pause(60_000)`
  }

  const { capture } = await openStories(stories, { timeoutMs: 1500, startMs: 2500 })

  expect(await capture("starts")).toMatchObject({ status: "captured" })

  const { capture: captureElsewhere } = await openStories(stories, { timeoutMs: 1500, startMs: 2500 })

  expect(await captureElsewhere("hangs")).toMatchObject({
    status: "failed",
    message: "The story didn't finish within 1.5 seconds."
  })
})

it("gives up on a Storybook that never starts", async () => {
  const { capture } = await openStories({ story: "" }, { timeoutMs: 500, startMs: 60_000 })

  expect(await capture("story")).toMatchObject({
    status: "failed",
    message: "The code of the Storybook and the story didn't load within 1.5 seconds."
  })
})

it("gives up on a page that got stuck after the last story", async () => {
  const { page, capture } = await openStories({ card: `root.innerHTML = "<h1>Card</h1>"` }, { timeoutMs: 1500 })
  await capture("card")

  void page
    .evaluate(() => {
      for (;;) {
        // It only ends when the browser closes.
      }
    })
    .catch(() => undefined)

  await expect(capture("card", { width: 300 })).rejects.toThrow("The story's page stopped responding.")
})
