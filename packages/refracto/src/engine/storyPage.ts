import type { Browser, Page, Request } from "playwright"
import type { CaptureMode, Viewport } from "../contracts/captureMode.ts"
import type { Box, StoryIdentity } from "../contracts/runRecord.ts"
import { keepBrowserClock } from "./browserClock.ts"
import { createAnswerReader, type ReceivedAnswers } from "./externalFiles.ts"
import { captureWithoutIgnored, type IgnoredCapture } from "./ignoredElements.ts"
import { measureContent } from "./measureContent.ts"
import { describeUnfinished, RESPONSE_LIMIT_MS, waitForStabilizers } from "./pageLimits.ts"
import {
  drawStory,
  preparePage,
  readFailure,
  waitForStory,
  waitUntilStill,
  type Rest,
  type Stillness,
  type StoryReadiness
} from "./pageScripts.ts"
import type { PreparedStabilizers } from "./pageStabilizers.ts"
import { CONTEXT_OPTIONS } from "./renderingProfile.ts"
import { takeScreenshot, type OpenPage } from "./screenshot.ts"
import { RESET_PATH, readPathname } from "./siteServer.ts"
import type { ScreenshotSettings } from "./stabilizers/builtIn.ts"
import { isBuiltIn } from "./stabilizers/list.ts"
import type { StepClock } from "./stepTimes.ts"
import { recordTest, type RecordedTest } from "./testRecorder.ts"
import { withLimit } from "./withLimit.ts"

/**
 * How many times the limit of a story the code of the whole Storybook may take to start. Only a page's first story has to wait
 * for that, and its own time counts from then.
 */
const START_FACTOR = 3

/** How long to wait for requests that are still running once a story has finished. */
const NETWORK_LIMIT_MS = 3000

/** Requests that nothing on the page waits for, or that stay open on purpose. A story without its video fails anyway. */
const NEVER_LATE = new Set(["eventsource", "media", "ping"])

/** How long a page has to stay the same before its picture is taken. One that never does is captured after about 3 seconds. */
const STILL: Stillness = { quietMs: 50, mostLooks: 36 }

/** The same for a page that has to settle, for up to 3 seconds. Longer than the usual delay before a search starts. */
const SETTLED: Stillness = { quietMs: 500, mostLooks: 6 }

/** How often to wait again when a story starts new requests while it settles. */
const SETTLE_ROUNDS = 3

/** How often to draw a story that changes again while it is drawn. */
const DRAW_ATTEMPTS = 3

/** What Playwright says when a page goes elsewhere. The words depend on how far Refracto had got by then. */
const LEFT_PAGE = /Execution context was destroyed|interrupted by another navigation/

export type StoryCapture = {
  /** Other hosts that had enough time to answer, and still hadn't when the picture was taken. */
  lateHosts: readonly string[]
  /** The screen that the story chose, when it isn't the one of its mode. */
  viewport: Viewport | null
} & (
  | {
      status: "captured"
      image: Uint8Array
      content: Box | null
      /** Null for a story that marks nothing. */
      ignored: IgnoredCapture | null
      accessibility: Extract<StoryReadiness, { status: "ready" }>["accessibility"]
      /** Null for a story without a test. */
      test: RecordedTest | null
    }
  | (Extract<StoryReadiness, { status: "failed" }> & { image: Uint8Array | null; content: Box | null })
)

/** One browser page that captures stories one after another. */
export interface StoryPage {
  page: Page
  capture(this: void, identity: StoryIdentity, mode: CaptureMode, patience?: Patience): Promise<StoryCapture>
  close(): Promise<void>
}

interface OpenedStory {
  readiness: Extract<StoryReadiness, { status: "ready" | "failed" }>
  /** The screen that the story chose, or null for the one of its mode. */
  viewport: Viewport | null
}

/** What to wait for that most stories don't need. */
export interface Patience {
  /** Changes that a story makes after it has finished, such as a list that opens late. */
  settle?: boolean
  /**
   * What Storybook itself waits for animations. A story that draws itself again in that time, for example because it changes
   * its own args, breaks without it.
   */
  takeTime?: boolean
}

export interface RequestWatcher {
  /** Called when a story asks for a file of the Storybook, with its path. */
  onSiteFile(this: void, file: string): void
  /**
   * Called when a story, or its service worker, asks another host for a file. The result is called when the browser has the
   * file.
   */
  onExternalRequest(this: void, host: string): (answers: ReceivedAnswers) => void
  /** Called when a file from another host didn't load. */
  onUnreachableHost(this: void, host: string): void
}

export async function openStoryPage(
  options: RequestWatcher & {
    browser: Browser
    siteUrl: string
    stabilizers: PreparedStabilizers
    timeoutMs: number
    clock: StepClock
  }
): Promise<StoryPage> {
  const { browser, clock, siteUrl, stabilizers, timeoutMs } = options
  const { origin } = new URL(siteUrl)
  const context = await browser.newContext(CONTEXT_OPTIONS)
  const page = await context.newPage()
  const devTools = browser.browserType().name() === "chromium" ? await context.newCDPSession(page) : null
  const requests = watchRequests(page, origin, options)
  let currentMode: CaptureMode | undefined
  let isFirst = true

  await page.addInitScript(keepBrowserClock)
  await page.addInitScript(preparePage)
  await page.addInitScript(stabilizers.script)
  await page.addInitScript(recordTest)

  // The cache for files stays, because loading Storybook again for every story would take most of the run.
  async function clearStorage() {
    if (!devTools) {
      if (!isFirst) {
        // setStorageState would evict the whole HTTP cache. Leave the story before clearing its databases.
        await Promise.all([context.clearCookies(), page.goto(siteUrl + RESET_PATH, { waitUntil: "domcontentloaded" })])
        await page.evaluate(clearOrigin)
      }

      return
    }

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
  async function waitForPage(stillness: Stillness): Promise<Rest> {
    for (let round = 0; round < SETTLE_ROUNDS; round += 1) {
      await requests.settle(NETWORK_LIMIT_MS)

      const still = page.evaluate(waitUntilStill, { ...stillness, timeoutMs })
      const rest = await withLimit(still, timeoutMs + RESPONSE_LIMIT_MS)

      if (!rest.isStill) {
        return rest
      }

      if (!requests.isBusy()) {
        break
      }
    }

    return { isStill: true }
  }

  /** Draws the story for its screenshot. If it hadn't finished changing after all, waits for it again. */
  async function draw(): Promise<void> {
    for (let attempt = 1; attempt <= DRAW_ATTEMPTS; attempt += 1) {
      const isLast = attempt === DRAW_ATTEMPTS

      if ((await waitForStabilizers(page, page.evaluate(drawStory, isLast), timeoutMs)) || isLast) {
        return
      }

      await waitForPage(STILL)
    }
  }

  /**
   * Opens a story, then waits for it to finish and to stop changing. One that chose another screen is opened again on that
   * one, because it has started to draw on the first by the time anyone can tell.
   */
  async function openStory(url: string, stillness: Stillness, viewport: Viewport | null = null): Promise<OpenedStory> {
    const startLimitMs = isFirst ? timeoutMs * START_FACTOR : null
    const limitMs = timeoutMs + (startLimitMs ?? 0)
    isFirst = false

    try {
      await clock.time("open", page.goto(url, { waitUntil: "commit", timeout: limitMs }))

      const { readiness, startedMs } = await clock.time(
        "render",
        withLimit(page.evaluate(waitForStory, { url, timeoutMs, startLimitMs }), limitMs + RESPONSE_LIMIT_MS)
      )

      if (startedMs !== null) {
        clock.note("start", startedMs)
      }

      if (readiness.status === "ready") {
        const rest = await clock.time("settle", waitForPage(stillness))

        if (!rest.isStill) {
          const message = describeTimeout(rest.waitingFor, timeoutMs)

          return { readiness: { status: "failed", reason: "timeout", message, test: readiness.test }, viewport }
        }
      }

      if (readiness.status === "resized") {
        if (viewport) {
          throw new Error("The story chose a different screen each time it was opened.")
        }

        // The next story gets the screen of its mode again.
        currentMode = undefined
        await page.setViewportSize(readiness.viewport)
        // It can have saved something by now, such as that someone closed a message.
        await withLimit(clearStorage(), timeoutMs)
        requests.reset()

        return await openStory(url, stillness, readiness.viewport)
      }

      if (readiness.status !== "left") {
        return { readiness, viewport }
      }
    } catch (error) {
      if (!(error instanceof Error && LEFT_PAGE.test(error.message))) {
        throw error
      }
    }

    throw new Error("The story left or reloaded its page.")
  }

  async function fail(failure: Extract<StoryReadiness, { status: "failed" }>, viewport: Viewport | null) {
    const lateHosts = requests.lateHosts()

    return { ...failure, lateHosts, viewport, ...(await takeLastLook({ page, devTools }, stabilizers.screenshot)) }
  }

  return {
    page,
    async capture(identity, mode, { settle = false, takeTime = false } = {}) {
      // The story before this one can be stuck by now.
      await clock.time("reset", withLimit(applyMode(mode).then(clearStorage), timeoutMs))
      requests.reset()
      const extraTime = takeTime ? await page.addInitScript(allowTime) : null
      const { readiness, viewport } = await openStory(storyUrl(siteUrl, identity, mode), settle ? SETTLED : STILL)
      await extraTime?.dispose()

      if (readiness.status === "failed") {
        return fail(readiness, viewport)
      }

      await clock.time("draw", draw())
      const lateFailure = await withLimit(page.evaluate(readFailure), timeoutMs)

      if (lateFailure) {
        return fail({ ...lateFailure, test: readiness.test }, viewport)
      }

      const lateHosts = requests.lateHosts()
      const takePicture = (part?: Box) => takeScreenshot({ page, devTools }, timeoutMs, stabilizers.screenshot, part)
      const image = await clock.time("screenshot", takePicture())

      // The page answers in this order, so it is measured before anything is hidden.
      const [content, ignored] = await clock.time(
        "measure",
        Promise.all([
          withLimit(page.evaluate(measureContent), timeoutMs),
          captureWithoutIgnored(page, takePicture, { timeoutMs })
        ])
      )

      const { accessibility, test } = readiness

      return { status: "captured", image, content, ignored, accessibility, test, lateHosts, viewport }
    },
    close: () => context.close()
  }
}

/** Runs on a blank page at the Storybook origin, with no open database connections from the story. */
async function clearOrigin() {
  localStorage.clear()
  sessionStorage.clear()
  const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? []
  await Promise.all(registrations.map((worker) => worker.unregister()))
  const [names, databases] = await Promise.all([caches.keys(), indexedDB.databases()])

  await Promise.all([
    ...names.map((name) => caches.delete(name)),
    ...databases.map(
      ({ name }) =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase(name!)
          request.onsuccess = () => resolve()
          request.onerror = () => reject(request.error)
        })
    )
  ])
}

/** Runs in the browser. */
function allowTime() {
  globalThis.__REFRACTO_TAKES_TIME__ = true
}

function describeTimeout(stabilizer: string | null, timeoutMs: number): string {
  return stabilizer === null || isBuiltIn(stabilizer)
    ? `The story's fonts, images, or videos didn't load within ${timeoutMs / 1000} seconds.`
    : describeUnfinished(stabilizer, timeoutMs)
}

/** Takes a picture of a story that failed. Its page may be broken too, so there can be nothing to see. */
async function takeLastLook(
  { page, devTools }: OpenPage,
  settings: ScreenshotSettings
): Promise<{ image: Uint8Array | null; content: Box | null }> {
  try {
    await withLimit(page.evaluate(drawStory, true), RESPONSE_LIMIT_MS)
    const image = await takeScreenshot({ page, devTools }, RESPONSE_LIMIT_MS, settings)

    return { image, content: await withLimit(page.evaluate(measureContent), RESPONSE_LIMIT_MS) }
  } catch {
    return { image: null, content: null }
  }
}

export function storyUrl(siteUrl: string, { storyId, hasTest }: StoryIdentity, mode: CaptureMode): string {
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

  if (hasTest) {
    // Without this, Storybook only reports the steps of a test inside its own window.
    url.searchParams.set("instrument", "true")
  }

  return url.href
}

/** What a story wants a file from another host for. Only the page's own requests say so, and not those of a service worker. */
interface FileUse {
  types: ReadonlySet<string>
  /** Resolves with the first request of the page. */
  known: Promise<void>
  add(this: void, type: string): void
}

function createFileUse(): FileUse {
  const types = new Set<string>()
  const { promise: known, resolve } = Promise.withResolvers<void>()

  return {
    types,
    known,
    add(type) {
      types.add(type)
      resolve()
    }
  }
}

function watchRequests(page: Page, origin: string, watcher: RequestWatcher) {
  const { onExternalRequest, onSiteFile, onUnreachableHost } = watcher
  const readAnswers = createAnswerReader()
  const external = new WeakMap<Request, { use: FileUse; report(answers: ReceivedAnswers): void }>()
  let uses = new Map<string, FileUse>()
  /** When the page asked for each file that hasn't arrived yet. */
  const pending = new Map<Request, number>()
  let notify: (() => void) | undefined

  function findUse(url: string): FileUse {
    const use = uses.get(url) ?? createFileUse()
    uses.set(url, use)

    return use
  }

  async function reportAnswers(request: Request) {
    const asked = external.get(request)

    if (!asked) {
      return
    }

    // The browser can report a service worker's request before the one of the page that it is for.
    await asked.use.known
    const answers = await readAnswers(request, asked.use.types)

    if (answers) {
      asked.report(answers)
    }
  }

  const finish = (request: Request) => {
    pending.delete(request)

    if (pending.size === 0) {
      notify?.()
    }
  }

  /**
   * The browser loads only the start of a long video, so its request may never finish. The page itself waits for the first
   * frame, so here it is enough that the file has started to arrive.
   */
  async function finishVideo(request: Request) {
    const response = await request.response().catch(() => null)
    const headers = response && (await request.allHeaders().catch(() => null))

    // Playwright has one resource type for video and sound.
    if (headers?.["sec-fetch-dest"] === "video") {
      finish(request)
    }
  }

  page.on("request", (request) => {
    const url = new URL(request.url())

    if (!url.protocol.startsWith("http")) {
      return
    }

    pending.set(request, performance.now())

    if (request.resourceType() === "media") {
      void finishVideo(request)
    }

    if (url.origin === origin) {
      onSiteFile(readPathname(url.pathname)?.slice(1) ?? "")
    } else {
      const use = findUse(request.url())
      use.add(request.resourceType())
      external.set(request, { use, report: onExternalRequest(url.host) })
    }
  })
  // The page only reports that its service worker answered, and not what the worker had to ask for.
  page.context().on("request", (request) => {
    const { host, origin: requestOrigin, protocol } = new URL(request.url())

    if (request.serviceWorker() && protocol.startsWith("http") && requestOrigin !== origin) {
      external.set(request, { use: findUse(request.url()), report: onExternalRequest(host) })
    }
  })
  page.context().on("requestfinished", (request) => {
    if (request.serviceWorker()) {
      void reportAnswers(request)
    }
  })
  // Nothing can tell whether a connection that stays open would bring the same again, so it never counts as answered.
  page.on("websocket", (socket) => void onExternalRequest(new URL(socket.url()).host))
  page.on("requestfinished", async (request) => {
    await reportAnswers(request)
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
    reset() {
      pending.clear()
      uses = new Map()
    },
    isBusy: () => pending.size > 0,
    lateHosts(): string[] {
      const latest = performance.now() - NETWORK_LIMIT_MS

      const late = [...pending].filter(
        ([request, askedAt]) => askedAt <= latest && external.has(request) && !NEVER_LATE.has(request.resourceType())
      )

      return [...new Set(late.map(([request]) => new URL(request.url()).host))]
    },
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
