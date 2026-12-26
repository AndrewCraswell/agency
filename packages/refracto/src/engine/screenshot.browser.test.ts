declare global {
  interface Window {
    seenChanges: string[]
  }
}

import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test"
import { CHROMIUM_LAUNCH_ARGS, CONTEXT_OPTIONS } from "./renderingProfile.ts"
import { takeScreenshot } from "./screenshot.ts"
import type { ScreenshotSettings } from "./stabilizers/builtIn.ts"

const STILL: ScreenshotSettings = { animations: "disabled", caret: "hide" }

let browser: Browser

beforeAll(async () => {
  browser = await chromium.launch({ args: [...CHROMIUM_LAUNCH_ARGS] })
  // The first page of a browser gets its size a little later than all others.
  const page = await browser.newPage()
  await page.setContent(TALL)
  await page.waitForTimeout(500)
  await page.close()
}, 60_000)

afterAll(() => browser.close(), 60_000)

/** Opens a page of 400 by 300 pixels. */
async function open(html: string): Promise<Page> {
  const context = await browser.newContext({ ...CONTEXT_OPTIONS, viewport: { width: 400, height: 300 } })
  onTestFinished(() => context.close())
  const page = await context.newPage()
  await page.setContent(`<!doctype html><style>body { margin: 0 }</style>${html}`)
  await page.waitForTimeout(100)

  return page
}

async function capture(page: Page): Promise<Uint8Array> {
  return takeScreenshot({ page, devTools: await page.context().newCDPSession(page) }, 10_000, STILL)
}

const text = (lines: number) => "<p>Portland</p>".repeat(lines)
const TALL = text(43)
const WIDE = `<div style="width: 900px; background: linear-gradient(90deg, red, blue)">${text(3)}</div>`

describe("a page that is larger than its window", () => {
  const redden = `document.body.style.background = "red"`

  it.each([
    ["to its window", `addEventListener("resize", () => { ${redden} })`],
    ["a moment later", `addEventListener("resize", () => setTimeout(() => { ${redden} }))`],
    ["to its visible part", `visualViewport.addEventListener("resize", () => { ${redden} })`],
    ["to a media query", `matchMedia("(max-width: 100px)").onchange = () => { ${redden} }`],
    [
      "to the size of an element",
      `let isFirst = true
       new ResizeObserver(() => { if (!isFirst) { ${redden} } isFirst = false }).observe(document.body)`
    ],
    ["in an iframe", `document.querySelector("iframe").contentWindow.addEventListener("resize", () => { ${redden} })`]
  ])("doesn't show how a story reacts %s", async (_name, script) => {
    for (const content of [TALL, WIDE]) {
      // A page also gets these events while it opens.
      const page = await open(`${content}<iframe style="width: 100%"></iframe>`)
      await page.addScriptTag({ content: script })
      await page.waitForTimeout(50)
      await capture(page)
      await page.waitForTimeout(50)

      expect(await page.evaluate(() => document.body.style.background)).toBe("")
    }
  })

  it.each([
    ["with only text", TALL],
    ["wider than the window", WIDE],
    ["longer than most", text(700)],
    [
      "with fixed and sticky parts",
      `<div style="position: fixed; right: 0; bottom: 0; background: lime">Seattle</div>
       <div style="height: 100vh; background: pink"></div>${TALL}
       <div style="position: sticky; bottom: 0; background: cyan">Tacoma</div>`
    ],
    ["scrolled down", `${TALL}<script>scrollTo(0, 500)</script>`],
    [
      "with an open dialog",
      `${TALL}<dialog>${text(3)}</dialog><script>document.querySelector("dialog").showModal()</script>`
    ],
    ["with effects", `<div style="transform: rotate(3deg); box-shadow: 0 0 40px red">${TALL}</div>`],
    ["with an iframe", `<iframe style="height: 700px" srcdoc="${text(20)}"></iframe>${text(5)}`],
    [
      "with animations",
      `<style>@keyframes move { from { margin-left: 0 } to { margin-left: 90px } }</style>
       <div style="animation: move 9s forwards">Ends</div><div style="animation: move 1s infinite">Never ends</div>${TALL}`
    ],
    ["with a text cursor", `<input autofocus value="Portland">${TALL}`]
  ])("looks as in Playwright's own screenshot, %s", async (_name, html) => {
    const own = await capture(await open(html))
    const theirs = await (await open(html)).screenshot({ animations: "disabled", fullPage: true, scale: "css" })

    expect(Buffer.compare(own, theirs)).toBe(0)
  })
})

describe("holding still", () => {
  const ENDLESS = `<style>@keyframes blink { from { opacity: 0 } }</style><b style="animation: blink 1s infinite">Seattle</b>`

  it("changes no element, and leaves nothing behind", async () => {
    const page = await open(`<input autofocus>${ENDLESS}<div><template shadowrootmode="open"><input></template></div>
      <script>
        window.seenChanges = []
        new MutationObserver((changes) => window.seenChanges.push(...changes.map(({ type }) => type)))
          .observe(document, { attributes: true, childList: true, subtree: true })
      </script>`)

    await capture(page)

    const state = await page.evaluate(() => ({
      changes: window.seenChanges,
      sheets: document.adoptedStyleSheets.length,
      cursor: getComputedStyle(document.querySelector("input")!).caretColor,
      animation: document.getAnimations()[0]?.playState
    }))

    expect(state).toEqual({ changes: [], sheets: 0, cursor: "rgb(0, 0, 0)", animation: "running" })
  })

  it.each([
    ["in its style sheet", "<style>#field { caret-color: red !important }</style><input id='field'>"],
    ["on the field", "<input id='field' style='caret-color: red !important'>"],
    [
      "in its shadow root",
      `<div><template shadowrootmode="open"><input style="caret-color: red !important"></template></div>`
    ]
  ])("hides a text cursor that has its own color %s, and brings it back", async (_name, html) => {
    const page = await open(html)
    const field = page.locator("input")
    const readStyle = () => field.evaluate((input) => [getComputedStyle(input).caretColor, input.style.cssText])

    await field.evaluate((input) => {
      input.style.outline = "none"
      input.style.fontSize = "100px"
    })

    const style = await readStyle()
    const withoutCursor = await capture(page)
    await field.focus()

    // The cursor blinks, but it always shows right after the field gets the focus.
    expect(Buffer.compare(await capture(page), withoutCursor)).toBe(0)
    expect(await readStyle()).toEqual(style)
  })

  it("keeps the font that code is shown in", async () => {
    // On Windows, Playwright's own picture of a tall page changes it for good, from Consolas to Courier New.
    const page = await open(`<code style="font-size: 20px">const city = "Portland"</code>${TALL}`)
    const readWidth = () => page.locator("code").evaluate((code) => code.getBoundingClientRect().width)
    const width = await readWidth()
    await capture(page)

    expect(await readWidth()).toBe(width)
  })

  it("doesn't wait for an iframe that never loads", async () => {
    const page = await open(TALL)
    await page.route("**/never", () => undefined)

    await page.evaluate(() => {
      document.body.appendChild(document.createElement("iframe")).src = "https://refracto.test/never"
    })

    await expect(capture(page)).resolves.toBeInstanceOf(Uint8Array)
  })
})

it("still tells pages that they are used with a mouse", async () => {
  const page = await open("")

  expect(await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches)).toBe(true)
})
