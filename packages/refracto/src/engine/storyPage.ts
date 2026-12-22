import type { Browser, Page } from "playwright"
import type { StoryIdentity } from "../contracts/runRecord.ts"
import type { CaptureMode } from "./capturePlan.ts"
import { preparePage, waitForStory, type StoryReadiness } from "./pageScripts.ts"
import { CONTEXT_OPTIONS } from "./renderingProfile.ts"
import { takeScreenshot } from "./screenshot.ts"

/** The date that every story sees: noon UTC on January 1, 2026. */
const START_TIME = Date.UTC(2026, 0, 1, 12)

/** How long to wait for requests that are still running once a story has finished. */
const NETWORK_LIMIT_MS = 3000

/** How much longer than the story's own timeout to wait for the page to answer. */
const RESPONSE_LIMIT_MS = 2000

export type StoryCapture =
  | {
      status: "captured"
      image: Uint8Array
      accessibility: Extract<StoryReadiness, { status: "ready" }>["accessibility"]
    }
  | Extract<StoryReadiness, { status: "failed" }>

/** One browser page that captures stories one after another. */
export interface StoryPage {
  page: Page
  capture(identity: StoryIdentity, mode: CaptureMode): Promise<StoryCapture>
  close(): Promise<void>
}

export async function openStoryPage(options: {
  browser: Browser
  siteUrl: string
  timeoutMs: number
  onExternalHost(host: string): void
}): Promise<StoryPage> {
  const { browser, siteUrl, timeoutMs, onExternalHost } = options
  const { origin } = new URL(siteUrl)
  const context = await browser.newContext(CONTEXT_OPTIONS)
  const page = await context.newPage()
  const devTools = await context.newCDPSession(page)
  const requests = watchRequests(page, origin, onExternalHost)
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

  return {
    page,
    async capture(identity, mode) {
      await applyMode(mode)
      await clearStorage()
      requests.reset()
      await page.goto(storyUrl(siteUrl, identity.storyId, mode), { waitUntil: "commit", timeout: timeoutMs })
      const readiness = await withLimit(page.evaluate(waitForStory, timeoutMs), timeoutMs + RESPONSE_LIMIT_MS)

      if (readiness.status === "failed") {
        return readiness
      }

      await requests.settle(NETWORK_LIMIT_MS)
      const image = await takeScreenshot(page, timeoutMs)

      return { status: "captured", image, accessibility: readiness.accessibility }
    },
    close: () => context.close()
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

function watchRequests(page: Page, origin: string, onExternalHost: (host: string) => void) {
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

    if (url.origin !== origin) {
      onExternalHost(url.host)
    }
  })
  page.on("requestfinished", finish)
  page.on("requestfailed", finish)

  return {
    reset: () => pending.clear(),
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
