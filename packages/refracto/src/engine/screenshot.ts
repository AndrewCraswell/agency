import { retry } from "es-toolkit"
import type { CDPSession, Frame, Page } from "playwright"
import type { Box } from "../contracts/runRecord.ts"
import type { ScreenshotSettings } from "./stabilizers/builtIn.ts"
import { withLimit } from "./withLimit.ts"

const RETRIES = 6

/** How long to wait before the first retry. Each wait is twice as long as the last, so all of them take 3 seconds. */
const FIRST_WAIT_MS = 50

/** How long the page waits for an iframe that doesn't answer, such as one that is still loading. */
const FRAME_LIMIT_MS = 1000

declare global {
  /** Set while a frame holds still for a picture. */
  var __REFRACTO_LET_GO__: (() => void) | undefined
}

/** A page, and the connection to its browser. */
export interface OpenPage {
  page: Page
  devTools: CDPSession | null
}

/**
 * Takes a screenshot of the whole page, or of one part of it. The page doesn't notice.
 *
 * Playwright's own screenshot can't promise that. For a page that is larger than its window, it asks Chromium to capture
 * beyond the window. Chromium then tells the page that its window is 1 × 1 pixels, and right after that the real size
 * again. A story that reacts to the size of its window is in the middle of that when the picture is taken. With
 * `mainFrameClipsContent=false`, Chromium draws the rest of the page anyway.
 */
export async function takeScreenshot(
  { page, devTools }: OpenPage,
  timeoutMs: number,
  settings: ScreenshotSettings = {},
  part?: Box
): Promise<Uint8Array> {
  const iframes = page.frames().filter((frame) => frame !== page.mainFrame())

  async function inIframes<T>(run: (frame: Frame) => Promise<T>) {
    await Promise.all(iframes.map((frame) => withLimit(run(frame), FRAME_LIMIT_MS).catch(() => undefined)))
  }

  async function capture() {
    await inIframes((frame) => frame.evaluate(holdStill, settings))

    try {
      const size = await page.evaluate(holdStill, settings)
      const [x, y, width, height] = part ?? [0, 0, ...size]

      if (!devTools) {
        return await page.screenshot({
          fullPage: true,
          clip: { x, y, width, height },
          timeout: timeoutMs,
          caret: "initial"
        })
      }

      const { data } = await devTools.send("Page.captureScreenshot", { clip: { x, y, width, height, scale: 1 } })

      return Buffer.from(data, "base64")
    } finally {
      const letGo = () => globalThis.__REFRACTO_LET_GO__?.()
      await Promise.all([page.evaluate(letGo).catch(() => undefined), inIframes((frame) => frame.evaluate(letGo))])
    }
  }

  return withLimit(retryRefusals(capture), timeoutMs)
}

/**
 * On a busy machine, Chromium sometimes refuses a picture because it has nothing drawn yet. It says so within milliseconds,
 * so asking again at once only gets the same answer.
 */
export const retryRefusals = <T>(capture: () => Promise<T>): Promise<T> =>
  retry(capture, {
    retries: RETRIES,
    delay: (attempt) => FIRST_WAIT_MS * 2 ** attempt,
    shouldRetry: (error) => error instanceof Error && error.message.includes("Unable to capture screenshot")
  })

/**
 * Holds still what moves by itself, in the same way as Playwright does for its own screenshots. Returns the size of the
 * page.
 *
 * Playwright sends this function to the browser as text. It can't use anything from outside its own body, except types.
 */
function holdStill({ animations, caret }: ScreenshotSettings): [width: number, height: number] {
  type Root = Document | ShadowRoot

  const roots: Root[] = []
  const undo: (() => void)[] = []

  function collectRoots(root: Root) {
    roots.push(root)

    for (const { shadowRoot } of root.querySelectorAll("*")) {
      if (shadowRoot) {
        collectRoots(shadowRoot)
      }
    }
  }

  /** Changes no element, so a story that watches its own page doesn't notice. */
  function hideTextCursor() {
    const fields = "input, textarea, [contenteditable]"
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`${fields} { caret-color: transparent !important }`)

    for (const root of roots) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]

      undo.push(() => {
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter((other) => other !== sheet)
      })
    }

    for (const { activeElement: focused } of roots) {
      const isHidden =
        !(focused instanceof HTMLElement) ||
        !focused.matches(fields) ||
        getComputedStyle(focused).caretColor === "rgba(0, 0, 0, 0)"

      // Only the field with the focus has a cursor. The story's own style can be stronger than the style sheet.
      if (!isHidden) {
        const { style } = focused
        const [color, priority] = [style.getPropertyValue("caret-color"), style.getPropertyPriority("caret-color")]
        style.setProperty("caret-color", "transparent", "important")
        undo.push(() => style.setProperty("caret-color", color, priority))
      }
    }
  }

  /** Shows each animation at its end, and takes off those that never end. */
  function stopAnimations() {
    const endless = new Set<Animation>()

    function stop(root: Root) {
      for (const animation of root.getAnimations()) {
        const endTime = animation.effect?.getComputedTiming().endTime

        if (endTime === undefined || animation.playbackRate === 0 || endless.has(animation)) {
          continue
        }

        if (Number.isFinite(endTime)) {
          animation.finish()
        } else {
          animation.cancel()
          endless.add(animation)
        }
      }
    }

    for (const root of roots) {
      const stopNew = () => stop(root)
      stopNew()

      for (const event of ["transitionrun", "animationstart"]) {
        root.addEventListener(event, stopNew)
        undo.push(() => root.removeEventListener(event, stopNew))
      }
    }

    undo.push(() => {
      for (const animation of endless) {
        animation.play()
      }
    })
  }

  globalThis.__REFRACTO_LET_GO__?.()

  globalThis.__REFRACTO_LET_GO__ = () => {
    delete globalThis.__REFRACTO_LET_GO__

    for (const step of undo) {
      step()
    }
  }

  collectRoots(document)

  if (caret === "hide") {
    hideTextCursor()
  }

  if (animations === "disabled") {
    stopAnimations()
  }

  const { body, documentElement } = document

  return [
    Math.max(body.scrollWidth, body.offsetWidth, documentElement.scrollWidth, documentElement.offsetWidth),
    Math.max(body.scrollHeight, body.offsetHeight, documentElement.scrollHeight, documentElement.offsetHeight)
  ]
}
