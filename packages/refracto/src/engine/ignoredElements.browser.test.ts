import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest"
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

const capture = (page: Page, selector?: string) =>
  captureWithoutIgnored(page, () => takeScreenshot(page, 10_000), selector)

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

  it("follows text that wraps, line by line", async () => {
    const areas = await find(
      `<p style="margin: 0; width: 100px; font: 20px/30px monospace">Now <span data-refracto-ignore>12:00 12:01</span> UTC</p>`
    )

    expect(areas).toHaveLength(2)
    expect(areas[0]?.[0]).toBeGreaterThan(areas[1]?.[0] ?? Infinity)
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
  /** Shows a time in several places, all of them marked. The rest of the page never changes. */
  const showTime = (time: string) =>
    `<body style="background: linear-gradient(120deg, #fde, #def)">
    <p>Updated at <span data-refracto-ignore style="background: #ffb; box-shadow: 0 2px 8px black">${time}</span></p>
    ${shadow(`<style>i { transition: opacity 5s; opacity: 0.9 }</style><i class="refracto-ignore">${time}</i>`)}
    <div data-refracto-ignore><dialog>${time}</dialog></div>
    <p>End</p>
    <script>
      document.querySelector("dialog").show()
      window.changes = 0
      new MutationObserver(() => { window.changes += 1 }).observe(document, {
        attributes: true, characterData: true, childList: true, subtree: true
      })
    </script>`

  it("gives the same picture whatever they show, and leaves the page exactly as it was", async () => {
    const pictures = await Promise.all(
      ["9:41 AM", "11:08 AM"].map(async (time) => {
        const page = await open(showTime(time))
        const before = await takeScreenshot(page, 10_000)
        const hidden = (await capture(page))!.image
        const state = await page.evaluate(() => {
          const root = document.querySelector("div")?.shadowRoot
          const text = root?.querySelector("i")

          return {
            changes: Reflect.get(window, "changes"),
            opacity: text && getComputedStyle(text).opacity,
            running: root?.getAnimations().length,
            sheets: document.adoptedStyleSheets.length + (root?.adoptedStyleSheets.length ?? 0)
          }
        })

        expect(state).toEqual({ changes: 0, opacity: "0.9", running: 0, sheets: 0 })
        expect(Buffer.compare(await takeScreenshot(page, 10_000), before)).toBe(0)

        return { before, hidden }
      })
    )
    const [first, second] = pictures

    expect(Buffer.compare(first!.before, second!.before)).not.toBe(0)
    expect(Buffer.compare(first!.hidden, first!.before)).not.toBe(0)
    expect(Buffer.compare(first!.hidden, second!.hidden)).toBe(0)
  })
})
