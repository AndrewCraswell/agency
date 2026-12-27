declare global {
  interface Window {
    noticed: number
    noticedEvents: string[]
    countLeftovers: () => number
  }
}

import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test"
import type { Box } from "../contracts/runRecord.ts"
import { readPngSize } from "../pngSize.ts"
import { captureWithoutIgnored } from "./ignoredElements.ts"
import { CHROMIUM_LAUNCH_ARGS, CONTEXT_OPTIONS } from "./renderingProfile.ts"
import { takeScreenshot } from "./screenshot.ts"

let browser: Browser

beforeAll(async () => {
  browser = await chromium.launch({ args: [...CHROMIUM_LAUNCH_ARGS] })
}, 60_000)

afterAll(() => browser.close(), 60_000)

/** Opens a page of 400 by 300 pixels. */
async function open(html: string): Promise<Page> {
  const context = await browser.newContext({ ...CONTEXT_OPTIONS, viewport: { width: 400, height: 300 } })
  onTestFinished(() => context.close())
  const page = await context.newPage()
  await page.setContent(`<!doctype html><style>body { margin: 0 } b { display: block }</style>${html}`)

  return page
}

/** Writes a box at a place on the page. */
const place = (
  [left, top, width, height]: readonly [number, number, number, number],
  { attributes = "data-refracto-ignore", style = "", content = "" } = {}
) =>
  `<b ${attributes} style="position: absolute; left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px; ${style}">${content}</b>`

/** Adds an element with a shadow root. */
const shadow = (content: string, slotted = "") =>
  `<div><template shadowrootmode="open"><style>b { display: block }</style>${content}</template>${slotted}</div>`

async function photograph(page: Page, part?: Box): Promise<Uint8Array> {
  const devTools = await page.context().newCDPSession(page)

  return takeScreenshot({ page, devTools }, 10_000, {}, part)
}

const capture = (page: Page, selector?: string) =>
  captureWithoutIgnored(page, (part) => photograph(page, part), { timeoutMs: 10_000, selector })

async function find(html: string, selector?: string) {
  return (await capture(await open(html), selector))?.areas ?? []
}

describe("finding marked elements", () => {
  it("reads the attribute and the class, but not an attribute that React turned off", async () => {
    expect(
      await find(
        place([10, 10, 20, 20]) +
          place([50, 10, 20, 20], { attributes: `data-refracto-ignore="true"` }) +
          place([90, 10, 20, 20], { attributes: `class="time refracto-ignore"` }) +
          place([130, 10, 20, 20], { attributes: `data-refracto-ignore="false"` }) +
          place([170, 10, 20, 20], { attributes: "" })
      )
    ).toEqual([
      [10, 10, 20, 20],
      [50, 10, 20, 20],
      [90, 10, 20, 20]
    ])
  })

  it("takes other selectors, for markup that nobody can edit", async () => {
    expect(await find(place([10, 10, 20, 20], { attributes: `id="map"` }), "#map")).toEqual([[10, 10, 20, 20]])
  })

  it("covers nested ones once, and what sticks out of them separately", async () => {
    expect(
      await find(
        place([10, 10, 100, 100], {
          content: place([10, 10, 20, 20]) + place([200, 150, 30, 30], { attributes: "" })
        })
      )
    ).toEqual([
      [10, 10, 100, 100],
      [210, 160, 30, 30]
    ])
  })

  it("looks into shadow roots, and at what a component puts into a marked slot", async () => {
    expect(
      await find(
        shadow(shadow(place([10, 10, 20, 20]))) +
          shadow(
            `<div data-refracto-ignore style="display: contents"><slot></slot></div>`,
            place([50, 10, 20, 20], { attributes: "" })
          )
      )
    ).toEqual([
      [10, 10, 20, 20],
      [50, 10, 20, 20]
    ])
  })

  it("leaves out what can't be seen", async () => {
    expect(
      await find(
        [
          place([10, 10, 20, 20], { style: "display: none" }),
          place([10, 10, 20, 20], { style: "visibility: hidden" }),
          place([10, 10, 20, 20], { style: "opacity: 0" }),
          place([10, 10, 20, 20], { attributes: "", style: "opacity: 0", content: place([0, 0, 5, 5]) }),
          place([10, 10, 0, 20]),
          place([10, 10, 1, 1], { style: "overflow: hidden", content: "Only for screen readers" }),
          place([-50, 10, 20, 20]),
          `<details><summary>Closed</summary><b data-refracto-ignore>Inside</b></details>`
        ].join("")
      )
    ).toEqual([])
  })

  it("cuts off what the page or a box around it cuts off", async () => {
    const box = { attributes: "", style: "overflow: hidden" }

    expect(
      await find(
        place([-10, 10, 30, 20]) +
          place([50, 50, 40, 40], { ...box, content: place([30, 30, 100, 100]) }) +
          place([50, 150, 40, 40], { ...box, content: place([60, 60, 100, 100]) })
      )
    ).toEqual([
      [0, 10, 20, 20],
      [80, 80, 10, 10]
    ])
  })

  it("keeps a menu that sticks out of a box, because the box doesn't cut it off", async () => {
    const box = (menu: string) => `<div style="overflow: hidden; width: 50px; height: 20px">${menu}</div>`

    expect(
      await find(
        box(place([100, 40, 60, 60])) +
          box(place([200, 40, 60, 60], { style: "position: fixed" })) +
          `<div style="transform: translateX(0)">${box(place([300, 40, 60, 60]))}</div>`
      )
    ).toEqual([
      [100, 40, 60, 60],
      [200, 40, 60, 60],
      [300, 80, 60, 60]
    ])
  })

  it.each([
    ["an element", ""],
    ["an element without a box", "display: contents"]
  ])("covers each line of the text in %s", async (_name, style) => {
    const areas = await find(
      `<p style="margin: 0; font: 20px/30px monospace">Now <span data-refracto-ignore style="${style}">12:00<br>12:01</span> UTC</p>`
    )

    expect(areas).toHaveLength(2)
    // The first line starts after "Now". The second starts at the edge.
    expect(areas[0]?.[0]).toBeGreaterThan(0)
    expect(areas[1]?.[0]).toBe(0)
    expect(areas[1]?.[1]).toBe(areas[0]![1] + 30)
  })

  it("covers text that a component puts into a marked slot", async () => {
    const text = `<span style="font: 20px/30px monospace">12:00</span>`
    const slot = `<div data-refracto-ignore style="display: contents; font: 20px/30px monospace"><slot></slot></div>`

    expect(await find(shadow(slot, "12:00"))).toEqual(await find(shadow(slot, text)))
    expect(await find(shadow(slot, "12:00"))).toHaveLength(1)
    expect(await find(shadow(slot, "\n"))).toEqual([])
  })

  it("measures from the top of a long page, even when the story has scrolled", async () => {
    const page = await open(`<div style="height: 9000px"></div>${place([10, 8000, 20, 20])}`)
    await page.evaluate(() => scrollTo(0, 5000))

    expect((await capture(page))?.areas).toEqual([[10, 8000, 20, 20]])
  })

  it("covers the whole page when a story marks all of it", async () => {
    expect(
      await find(
        `<b style="height: 1000px">All of it</b><script>document.documentElement.className = "refracto-ignore"</script>`
      )
    ).toEqual([[0, 0, 400, 1000]])
  })
})

describe("hiding marked elements", () => {
  const NO_BOX = `data-refracto-ignore style="display: contents"`
  const MARKED_SLOT = `<div ${NO_BOX}><slot></slot></div>`

  /** Opens dialogs and focuses text fields, then counts everything that a story could notice about its own page. */
  const WATCH = `<script>
    const roots = [document]
    for (const root of roots) {
      root.querySelector("dialog")?.showModal()
      root.querySelector("input")?.focus()
      roots.push(...[...root.querySelectorAll("*")].flatMap(({ shadowRoot }) => shadowRoot ?? []))
    }
    window.noticed = 0
    const notice = () => { window.noticed += 1 }
    for (const root of roots) {
      const options = { attributes: true, characterData: true, childList: true, subtree: true }
      new MutationObserver(notice).observe(root, options)
      root.addEventListener("focusout", notice)
    }
    window.countLeftovers = () =>
      roots.reduce((total, root) => total + root.adoptedStyleSheets.length + root.getAnimations().length, 0)
    </script>`

  /** Shows content between two lines that it can't move. */
  const openPage = (content: string) =>
    open(`<body style="height: 300px; background: linear-gradient(120deg, #fde, #def)">
      <style>i { transition: all 5s; opacity: 0.9 } dialog::backdrop { background: none }</style>
      ${place([10, 200, 100, 20], { attributes: "", content: "Before" })}${content}
      ${place([10, 250, 100, 20], { attributes: "", content: "After" })}${WATCH}`)

  it.each<[string, (time: string) => string]>([
    ["an element", (time) => `<p>At <span data-refracto-ignore style="box-shadow: 0 2px 8px black">${time}</span></p>`],
    [
      "an element that insists on its opacity",
      (time) => `<p>At <span data-refracto-ignore style="opacity: 1 !important; transition: all 5s">${time}</span></p>`
    ],
    [
      "an element in one without a box that insists on its opacity",
      (time) =>
        `<style>#time { opacity: 1 !important }</style><p>At <span ${NO_BOX}><u id="time">${time}<br>UTC</u></span></p>`
    ],
    ["an element in a shadow root", (time) => shadow(`<i class="refracto-ignore">${time}</i>`)],
    ["text in an element without a box", (time) => `<p>At <span ${NO_BOX}>${time}</span></p>`],
    ["an element in one without a box", (time) => `<p>At <span ${NO_BOX}><i>${time}</i> <b>UTC</b></span></p>`],
    ["an element in a marked slot", (time) => shadow(MARKED_SLOT, `<i>${time}</i>`)],
    ["text in a marked slot", (time) => shadow(MARKED_SLOT, time)],
    [
      "an element that two components pass on",
      (time) => shadow(shadow(MARKED_SLOT, "<slot></slot>"), `<i>${time}</i>`)
    ],
    [
      "the shadow root of an element without a box",
      (time) => `<div ${NO_BOX}>${shadow(`${time}<i>${time}</i>`)}</div>`
    ],
    [
      "a component that has no box itself",
      (time) => `<div ${NO_BOX}><template shadowrootmode="open">${time} <i>${time}</i></template></div>`
    ],
    ["a text field that has the focus", (time) => `<span ${NO_BOX}>${time}<input value="${time}"></span>`],
    ["a dialog", (time) => `<div data-refracto-ignore><dialog>${time}</dialog></div>`],
    [
      "a dialog in the shadow root of an element",
      (time) =>
        `<div data-refracto-ignore>${shadow(`<style>dialog::backdrop { background: none }</style><dialog>${time}</dialog>`)}</div>`
    ]
  ])("draws the page without %s, and leaves it exactly as it was", async (_name, show) => {
    const [early, late] = await Promise.all(
      ["9:41 AM", "11:08:27 AM"].map(async (time) => {
        const page = await openPage(show(time))
        const before = await photograph(page)
        const hidden = (await capture(page))!.image

        expect(await page.evaluate(() => [window.noticed, window.countLeftovers()])).toEqual([0, 0])
        expect(Buffer.compare(await photograph(page), before)).toBe(0)

        return { before, hidden }
      })
    )

    const rest = show("").includes("At ") ? "<p>At </p>" : ""

    expect(Buffer.compare(early!.before, late!.before)).not.toBe(0)
    expect(Buffer.compare(early!.hidden, late!.hidden)).toBe(0)
    expect(Buffer.compare(early!.hidden, await photograph(await openPage(rest)))).toBe(0)
  })
})

describe("a marked element that makes the page larger", () => {
  const PAGE = `<style>body { padding: 16px; font: 16px/20px sans-serif } p { margin: 0 0 8px }</style>`
  const text = (lines: number) => "<p>Seattle</p>".repeat(lines)
  const log = (lines: number) => `<div data-refracto-ignore>${text(lines)}</div>`
  const space = (height: number) => `<div style="height: ${height}px"></div>`

  const beside = (...columns: string[]) =>
    `<div style="display: flex">${columns.map((column) => `<div>${column}</div>`).join("")}</div>`

  /** Takes the picture that gets compared. A page that marks nothing has only one. */
  async function draw(html: string): Promise<Uint8Array> {
    const page = await open(PAGE + html)

    return (await capture(page))?.image ?? (await photograph(page))
  }

  it.each<[string, (lines: number) => string]>([
    ["below a page that fits in its window", (lines) => text(3) + log(lines)],
    ["below a longer page", (lines) => text(30) + log(lines)],
    ["beside a longer text", (lines) => beside(text(30), log(lines))],
    ["beside empty space", (lines) => beside(space(900), log(lines))],
    ["in a slot", (lines) => text(30) + shadow(`<div data-refracto-ignore><slot></slot></div>`, text(lines))],
    [
      "to the side",
      (lines) => `${text(3)}<span data-refracto-ignore style="white-space: nowrap">${"Seattle ".repeat(lines)}</span>`
    ],
    [
      "on a page that is wider than its window anyway",
      (lines) => `<div style="width: 100vw">${text(30)}</div>${log(lines)}`
    ]
  ])("gives the same file however large it is, %s", async (_name, show) => {
    const [none, ...others] = await Promise.all([0, 1, 5, 40, 90].map((lines) => draw(show(lines))))

    for (const other of others) {
      expect(Buffer.compare(other, none!)).toBe(0)
    }
  })

  it.each<[string, (height: number) => string]>([
    ["what it pushes down", (height) => `${text(30)}<div data-refracto-ignore>${space(height)}</div><p>Tacoma</p>`],
    ["the border around it", (height) => `${text(30)}<div style="border: 1px solid">${log(height / 10)}</div>`],
    ["a color behind it", (height) => `${text(30)}<div style="background: #eee">${log(height / 10)}</div>`],
    ["empty space above it", (height) => text(30) + space(height) + log(40)],
    ["empty space below it", (height) => text(30) + log(40) + space(height)],
    ["empty space between two of them", (height) => text(30) + log(5) + space(height) + log(40)],
    ["empty space beside it", (height) => beside(space(1500 + height), log(40))],
    ["empty space to the side", (height) => `<div style="width: ${600 + height}px">${text(30)}</div>${log(40)}`]
  ])("still counts %s", async (_name, show) => {
    expect(Buffer.compare(await draw(show(10)), await draw(show(60)))).not.toBe(0)
  })
  it("doesn't let the story notice that its page was measured", async () => {
    const page = await open(
      `${PAGE}<style>
        @keyframes appear { from { color: red } }
        [data-refracto-ignore] { animation: appear 1ms }
        /* A text cursor that blinks would be in only one of the two pictures. */
        input { caret-color: transparent }
      </style>
      ${text(3)}
      <div id="box" style="height: 200px; overflow: auto">${text(3)}${log(20)}</div>
      <div data-refracto-ignore><input>${text(40)}</div>
      <script>
        window.noticedEvents = []
        const notice = (name) => () => { window.noticedEvents.push(name) }
        const marked = document.querySelectorAll("[data-refracto-ignore]")
        document.querySelector("input").focus()
        document.querySelector("#box").scrollTop = 300
        scrollTo(0, 500)
        setTimeout(() => {
          new MutationObserver(notice("mutation")).observe(document, { attributes: true, childList: true, subtree: true })
          for (const element of [document.body, ...marked]) {
            let isFirst = true
            new ResizeObserver(() => { if (!isFirst) notice("size")(); isFirst = false }).observe(element)
            new IntersectionObserver((entries) => { if (entries[0].intersectionRatio === 0) notice("place")() }).observe(element)
          }
          for (const name of ["animationstart", "animationcancel", "focusin", "focusout", "scroll"]) {
            document.addEventListener(name, notice(name), true)
          }
        }, 300)
      </script>`
    )

    const readPlace = () =>
      page.evaluate(() => [scrollY, document.querySelector("#box")!.scrollTop, document.activeElement?.tagName])

    await page.waitForTimeout(500)
    await page.evaluate(() => {
      window.noticedEvents = []
    })
    const before = { place: await readPlace(), picture: await photograph(page) }
    const hidden = (await capture(page))!.image
    await page.waitForTimeout(200)

    expect(before.place).toEqual([500, 300, "INPUT"])
    expect(await readPlace()).toEqual(before.place)
    expect(await page.evaluate(() => window.noticedEvents)).toEqual([])
    expect(Buffer.compare(await photograph(page), before.picture)).toBe(0)
    expect(readPngSize(hidden)!.height).toBeLessThan(readPngSize(before.picture)!.height)
  })
})
