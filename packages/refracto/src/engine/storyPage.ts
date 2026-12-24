import type { Browser, Page } from "playwright"
import type { CaptureMode } from "../contracts/captureMode.ts"
import type { Box, StoryIdentity } from "../contracts/runRecord.ts"
import { createAnswerReader, type ExternalAnswer } from "./externalFiles.ts"
import { measureContent } from "./measureContent.ts"
import {
  drawStory,
  preparePage,
  waitForStory,
  waitUntilStill,
  type Stillness,
  type StoryReadiness
} from "./pageScripts.ts"
import { CONTEXT_OPTIONS } from "./renderingProfile.ts"
import { takeScreenshot } from "./screenshot.ts"
import { readPathname } from "./siteServer.ts"

/** The date that every story sees: noon UTC on January 1, 2026. */
const START_TIME = Date.UTC(2026, 0, 1, 12)

/** How long to wait for requests that are still running once a story has finished. */
const NETWORK_LIMIT_MS = 3000

/** How long a page has to stay the same before its picture is taken. One that never does is captured after about a second. */
const STILL: Stillness = { quietMs: 50, mostLooks: 12 }

/** The same for a page that has to settle, for up to 3 seconds. Longer than the usual delay before a search starts. */
const SETTLED: Stillness = { quietMs: 500, mostLooks: 6 }

/** How often to wait again when a story starts new requests while it settles. */
const SETTLE_ROUNDS = 3

/** How often to draw a story that changes again while it is drawn. */
const DRAW_ATTEMPTS = 3

/** How much longer than the story's own timeout to wait for the page to answer. */
const RESPONSE_LIMIT_MS = 2000

/** What Playwright says when a page goes elsewhere. The words depend on how far Refracto had got by then. */
const LEFT_PAGE = /Execution context was destroyed|interrupted by another navigation/

export type StoryCapture =
  | {
      status: "captured"
      image: Uint8Array
      content: Box | null
      accessibility: Extract<StoryReadiness, { status: "ready" }>["accessibility"]
    }
  | (Extract<StoryReadiness, { status: "failed" }> & { image: Uint8Array | null; content: Box | null })

/** One browser page that captures stories one after another. */
export interface StoryPage {
  page: Page
  /** With `settle`, it also waits for changes that a story makes after it has finished, such as a list that opens late. */
  capture(identity: StoryIdentity, mode: CaptureMode, options?: { settle?: boolean }): Promise<StoryCapture>
  close(): Promise<void>
}

export interface RequestWatcher {
  /** Called when a story asks for a file of the Storybook, with its path. */
  onSiteFile(file: string): void
  /** Called when a story asks another host for a file. */
  onExternalHost(host: string): void
  /** Called when the browser has a file that the story asked another host for. */
  onExternalAnswer(answer: ExternalAnswer): void
  /** Called when a file from another host didn't load. */
  onUnreachableHost(host: string): void
}

export async function openStoryPage(
  options: RequestWatcher & { browser: Browser; siteUrl: string; timeoutMs: number }
): Promise<StoryPage> {
  const { browser, siteUrl, timeoutMs } = options
  const { origin } = new URL(siteUrl)
  const context = await browser.newContext(CONTEXT_OPTIONS)
  const page = await context.newPage()
  const devTools = await context.newCDPSession(page)
  const requests = watchRequests(page, origin, options)
  let currentMode: CaptureMode | undefined

  await page.addInitScript(preparePage, START_TIME)

  // The cache for files stays, because loading Storybook again for every story would take most of the run.
  async function clearStorage() {
    await devTools.send("Storage.clearDataForOrigin", {
      origin,
      storageTypes: "cookies,local_storage,indexeddb,cache_storage,service_workers,file_systems"
    })
  }

  async function applyMode(mode: CaptureMode) {
    if (mode === currentMode) {
      return
    }

    await page.setViewportSize(mode.viewport)
    await page.emulateMedia({ colorScheme: mode.colorScheme ?? "light" })
    currentMode = mode
  }

  /** Waits for requests and for the page itself, because each can set off the other. */
  async function waitForPage(stillness: Stillness): Promise<boolean> {
    for (let round = 0; round < SETTLE_ROUNDS; round += 1) {
      await requests.settle(NETWORK_LIMIT_MS)

      const isStill = page.evaluate(waitUntilStill, { ...stillness, timeoutMs })

      if (!(await withLimit(isStill, timeoutMs + RESPONSE_LIMIT_MS))) {
        return false
      }

      if (!requests.isBusy()) {
        break
      }
    }

    return true
  }

  /** Draws the story for its screenshot. If it hadn't finished changing after all, waits for it again. */
  async function draw(): Promise<void> {
    for (let attempt = 1; attempt <= DRAW_ATTEMPTS; attempt += 1) {
      const isLast = attempt === DRAW_ATTEMPTS

      if ((await withLimit(page.evaluate(drawStory, isLast), timeoutMs)) || isLast) {
        return
      }

      await waitForPage(STILL)
    }
  }

  /** Opens a story, then waits for it to finish and to stop changing. */
  async function openStory(url: string, stillness: Stillness): Promise<Exclude<StoryReadiness, { status: "left" }>> {
    try {
      await page.goto(url, { waitUntil: "commit", timeout: timeoutMs })
      const readiness = await withLimit(page.evaluate(waitForStory, { url, timeoutMs }), timeoutMs + RESPONSE_LIMIT_MS)

      if (readiness.status === "ready" && !(await waitForPage(stillness))) {
        const message = `The story's fonts or images didn't load within ${timeoutMs / 1000} seconds.`

        return { status: "failed", reason: "timeout", message }
      }

      if (readiness.status !== "left") {
        return readiness
      }
    } catch (error) {
      if (!(error instanceof Error && LEFT_PAGE.test(error.message))) {
        throw error
      }
    }

    throw new Error("The story left or reloaded its page.")
  }

  return {
    page,
    async capture(identity, mode, { settle = false } = {}) {
      await applyMode(mode)
      await clearStorage()
      requests.reset()
      const readiness = await openStory(storyUrl(siteUrl, identity.storyId, mode), settle ? SETTLED : STILL)

      if (readiness.status === "failed") {
        return { ...readiness, ...(await takeLastLook(page)) }
      }

      await draw()
      const image = await takeScreenshot(page, timeoutMs)

      const content = await page.evaluate(measureContent)

      return { status: "captured", image, content, accessibility: readiness.accessibility }
    },
    close: () => context.close()
  }
}

/** Takes a picture of a story that failed. Its page may be broken too, so there can be nothing to see. */
async function takeLastLook(page: Page): Promise<{ image: Uint8Array | null; content: Box | null }> {
  try {
    await withLimit(page.evaluate(drawStory, true), RESPONSE_LIMIT_MS)
    const image = await takeScreenshot(page, RESPONSE_LIMIT_MS)

    return { image, content: await withLimit(page.evaluate(measureContent), RESPONSE_LIMIT_MS) }
  } catch {
    return { image: null, content: null }
  }
}

/** Gives up on a page that is stuck, for example in an endless loop. Such a page can't run its own timeout. */
async function withLimit<T>(answer: Promise<T>, limitMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("The story's page stopped responding.")), limitMs)
  })

  try {
    return await Promise.race([answer, limit])
  } finally {
    clearTimeout(timer)
  }
}

export function storyUrl(siteUrl: string, storyId: string, mode: CaptureMode): string {
  // Refracto runs axe itself, so the accessibility addon's own check is turned off.
  const globals = { ...mode.globals, "a11y.manual": "!true" }
  const url = new URL("iframe.html", siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`)
  url.searchParams.set("id", storyId)
  url.searchParams.set("viewMode", "story")
  url.searchParams.set(
    "globals",
    Object.entries(globals)
      .map(([name, value]) => `${name}:${value}`)
      .join(";")
  )

  return url.href
}

function watchRequests(page: Page, origin: string, watcher: RequestWatcher) {
  const { onExternalAnswer, onExternalHost, onSiteFile, onUnreachableHost } = watcher
  const readAnswer = createAnswerReader()
  const pending = new Set<unknown>()
  let notify: (() => void) | undefined

  const finish = (request: unknown) => {
    pending.delete(request)

    if (pending.size === 0) {
      notify?.()
    }
  }

  page.on("request", (request) => {
    const url = new URL(request.url())

    if (!url.protocol.startsWith("http")) {
      return
    }

    pending.add(request)

    if (url.origin === origin) {
      onSiteFile(readPathname(url.pathname)?.slice(1) ?? "")
    } else {
      onExternalHost(url.host)
    }
  })
  // Nothing can tell whether a connection that stays open would bring the same again, so it never counts as answered.
  page.on("websocket", (socket) => onExternalHost(new URL(socket.url()).host))
  page.on("requestfinished", async (request) => {
    if (request.url().startsWith("http") && new URL(request.url()).origin !== origin) {
      const answer = await readAnswer(request)

      if (answer) {
        onExternalAnswer(answer)
      }
    }

    finish(request)
  })
  page.on("requestfailed", (request) => {
    const { origin: requestOrigin, host, protocol } = new URL(request.url())
    // Leaving a story also stops its requests. That says nothing about the host.
    const wasStopped = request.failure()?.errorText === "net::ERR_ABORTED"

    if (protocol.startsWith("http") && requestOrigin !== origin && !wasStopped) {
      onUnreachableHost(host)
    }

    finish(request)
  })

  return {
    reset: () => pending.clear(),
    isBusy: () => pending.size > 0,
    async settle(limitMs: number) {
      if (pending.size === 0) {
        return
      }

      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, limitMs)
        notify = () => {
          clearTimeout(timer)
          resolve()
        }
      })
      notify = undefined
    }
  }
}
