import type { AxeReporter, AxeResults, ContextProp, NodeResult, RunOptions, Spec } from "axe-core"
import type { Viewport } from "../contracts/captureMode.ts"
import type { Box, FailureReason, Violation, ViolationElement } from "../contracts/runRecord.ts"
import type { BrowserClock } from "./browserClock.ts"
import type { PageStabilizers } from "./pageStabilizers.ts"
import type { StillVideos } from "./stabilizers/videos.ts"
import type { RecordedTest } from "./testRecorder.ts"

/*
 * Playwright sends these functions to the browser as text. They can't use anything from outside their own body, except
 * types.
 */

export type StoryReadiness =
  | { status: "ready"; accessibility: { enabled: boolean; strict: boolean }; test: RecordedTest | null }
  | { status: "failed"; reason: FailureReason; message: string; test: RecordedTest | null }
  /** The browser shows another page by now, so there is no story to wait for. */
  | { status: "left" }
  | ResizedStory

/** The story chose another screen, so it has to be opened again on that one. */
interface ResizedStory {
  status: "resized"
  viewport: Viewport
}

export interface PageFingerprint {
  hash: string
  /** The page has content that a script can't read, such as an iframe, so an earlier result can't be reused. */
  isPartial: boolean
}

/** A violation as the page sends it, before its selectors are joined into text. */
export type PageViolation = Omit<Violation, "elements"> & {
  elements: (Omit<ViolationElement, "target"> & { target: NodeResult["target"] })[]
}

export interface PageCheck {
  violations: PageViolation[]
  /** The number of elements that pass each rule, for the rules that nothing breaks. */
  passes: Record<string, number>
}

interface AccessibilityScope {
  exclude?: ContextProp
  include?: ContextProp
}

interface AccessibilityParameters {
  config?: Spec
  context?: AccessibilityScope | ContextProp
  disable?: boolean
  options?: RunOptions
  test?: "error" | "off" | "todo"
}

interface StorybookChannel {
  on(event: string, listener: (payload: never) => void): void
}

/** A screen in Storybook's toolbar. Its sizes are CSS, such as `375px` or `100%`. */
interface StorybookScreen {
  styles?: { width?: string; height?: string } | null
}

type StoryFailure = Omit<Extract<StoryReadiness, { status: "failed" }>, "test">

declare global {
  var __STORYBOOK_ADDONS_CHANNEL__: StorybookChannel | undefined

  var __STORYBOOK_PREVIEW__:
    | {
        currentRender?: {
          story?: {
            parameters?: {
              a11y?: AccessibilityParameters
              viewport?: { disable?: boolean; options?: Readonly<Record<string, StorybookScreen>> }
            }
            playFunction?: (...args: never[]) => void | Promise<void>
            storyGlobals?: { a11y?: { manual?: boolean }; viewport?: string | { value?: string; isRotated?: boolean } }
          }
        }
      }
    | undefined

  var __REFRACTO__:
    | {
        /** Resolves once the story's code is there, with how long that took. */
        started: Promise<number>
        /** Resolves once the story was drawn for the first time, and before its play function runs. */
        drawn: Promise<void>
        /** Resolves only when the story chose another screen than the one it is drawn on. */
        otherScreen: Promise<ResizedStory>
        finished: Promise<StoryFailure | null>
        /** What went wrong so far. A story can still break after it finished. */
        failure: StoryFailure | null
        /** Storybook is about to wait for the story's animations. Never set for a story that gets the time for them. */
        isCompleting: boolean
        url: string
      }
    | undefined

  /** Set for a story that gets as much time as people's own Storybook gives it. */
  var __REFRACTO_TAKES_TIME__: boolean | undefined
  var __REFRACTO_STABILIZERS__: PageStabilizers | undefined
  var __REFRACTO_VIDEOS__: StillVideos | undefined

  var axe: {
    configure(spec: Spec): void
    getReporter(name: "v2"): AxeReporter
    reset(): void
    run<Context>(context: Context, options?: RunOptions): Promise<AxeResults>
  }
}

/**
 * Runs before any of the page's own scripts. Removes what the last story kept in the session, and listens for this one to
 * finish.
 */
export function preparePage() {
  if (window.top !== window) {
    return
  }

  sessionStorage.clear()

  const { promise: finished, resolve: finish } = Promise.withResolvers<StoryFailure | null>()
  const { promise: started, resolve: start } = Promise.withResolvers<number>()
  const { promise: drawn, resolve: finishDrawing } = Promise.withResolvers<void>()
  const { promise: otherScreen, resolve: chooseScreen } = Promise.withResolvers<ResizedStory>()
  const phasesUntilDrawn = new Set(["preparing", "loading", "beforeEach", "rendering"])

  const refracto: NonNullable<typeof globalThis.__REFRACTO__> = {
    started,
    drawn,
    otherScreen,
    finished,
    failure: null,
    isCompleting: false,
    url: location.href
  }

  globalThis.__REFRACTO__ = refracto
  // A story that breaks early never gets to the phase after it was drawn.
  void finished.then(() => finishDrawing())

  const describe = (error: { message?: string; name?: string } | undefined) =>
    error?.message ?? error?.name ?? "The story gave no details."

  /** A size in percent, or in another unit that depends on the window, says nothing about it. */
  const readPixels = (size: string | undefined) => Number(/^(\d+)(?:\.\d+)?(?:px)?$/.exec(size ?? "")?.[1]) || null

  /** Follows the story's own choice, like Storybook's toolbar and its own tests do. The project's default changes nothing. */
  function findOtherScreen(): Viewport | null {
    const { parameters, storyGlobals } = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story ?? {}
    const choice = storyGlobals?.viewport
    const { value = "", isRotated = false } = choice instanceof Object ? choice : { value: choice }

    // Storybook has these when a project lists none.
    const screens: Readonly<Record<string, StorybookScreen>> = parameters?.viewport?.options ?? {
      mobile1: { styles: { width: "320px", height: "568px" } },
      mobile2: { styles: { width: "414px", height: "896px" } },
      tablet: { styles: { width: "834px", height: "1112px" } },
      desktop: { styles: { width: "1280px", height: "1024px" } }
    }

    const { width: across, height: down } = screens[value]?.styles ?? {}
    const { innerWidth, innerHeight } = window
    const width = readPixels(isRotated ? down : across) ?? innerWidth
    const height = readPixels(isRotated ? across : down) ?? innerHeight
    const isSame = width === innerWidth && height === innerHeight

    return isSame || parameters?.viewport?.disable ? null : { width, height }
  }

  function listen(channel: StorybookChannel) {
    const fail = (reason: FailureReason, message: string) => {
      refracto.failure ??= { status: "failed", reason, message }
      finish(refracto.failure)
    }

    channel.on("storyPrepared", () => start(globalThis.__REFRACTO_CLOCK__.now()))
    channel.on("storyRenderPhaseChanged", ({ newPhase }: { newPhase: string }) => {
      refracto.isCompleting = newPhase === "completing" && !globalThis.__REFRACTO_TAKES_TIME__
      // Until then, Storybook still loads the story. After it, the story starts to draw.
      const viewport = newPhase === "loading" ? findOtherScreen() : null

      if (viewport) {
        chooseScreen({ status: "resized", viewport })
      }

      if (!phasesUntilDrawn.has(newPhase)) {
        finishDrawing()
      }
    })
    channel.on("storyMissing", () => {
      const details = document.querySelector("#error-message")?.textContent?.trim()
      fail("missing", details || "Storybook couldn't find this story.")
    })
    channel.on("storyErrored", ({ title, description }: { title: string; description: string }) =>
      fail("render", `${title}\n${description}`)
    )
    channel.on("storyThrewException", (error: Error) => fail("render", describe(error)))
    channel.on("configError", (error: Error) => fail("render", describe(error)))
    channel.on("playFunctionThrewException", (error: Error) => fail("play", describe(error)))
    channel.on("unhandledErrorsWhilePlaying", (errors: Error[]) => fail("play", errors.map(describe).join("\n")))
    channel.on(
      "storyFinished",
      ({ status, reporters }: { status: string; reporters?: { type: string; status: string }[] }) => {
        if (status !== "error") {
          finish(null)

          return
        }

        const failed = reporters?.filter((reporter) => reporter.status === "failed").map(({ type }) => type) ?? []
        fail("play", `Storybook reported a failure: ${failed.join(", ") || "no details"}.`)
      }
    )
  }

  let channel: StorybookChannel | undefined
  Object.defineProperty(globalThis, "__STORYBOOK_ADDONS_CHANNEL__", {
    configurable: true,
    get: () => channel,
    set(value: StorybookChannel) {
      channel = value
      listen(value)
      globalThis.__REFRACTO_TEST__?.listen(value)
    }
  })
}

/**
 * Waits for the story to render and its play function to finish. With `startLimitMs`, its time only counts from when its code
 * is there, and that may take this long. `startedMs` is how long it took. It is null for a Storybook that didn't say so.
 */
export async function waitForStory({
  startLimitMs,
  timeoutMs,
  url
}: {
  url: string
  timeoutMs: number
  startLimitMs: number | null
}): Promise<{ readiness: StoryReadiness; startedMs: number | null }> {
  const refracto = globalThis.__REFRACTO__

  // The address that the page was opened with, because a story may change its own with `history.pushState`.
  if (refracto?.url !== url) {
    return { readiness: { status: "left" }, startedMs: null }
  }

  const { finished, otherScreen, started } = refracto
  let startedMs: number | null = null

  const failAfter = async (ms: number, message: string): Promise<StoryFailure> => {
    // Not with the page's `setTimeout`, because the stabilizers would wait for this timer as if it were the story's.
    await new Promise((resolve) => AbortSignal.timeout(ms).addEventListener("abort", resolve))

    return { status: "failed", reason: "timeout", message: `${message} within ${ms / 1000} seconds.` }
  }

  const starting = started.then((ms) => {
    startedMs = ms

    return null
  })

  const lateStart =
    startLimitMs === null
      ? null
      : await Promise.race([
          starting,
          finished.then(() => null),
          failAfter(startLimitMs, "The code of the Storybook and the story didn't load")
        ])

  const failure =
    lateStart ??
    // A quick story can have finished by now, so what it chose comes first.
    (await Promise.race([otherScreen, finished, failAfter(timeoutMs, "The story didn't finish")]))

  if (failure?.status === "resized") {
    return { readiness: failure, startedMs }
  }

  const test = globalThis.__REFRACTO_TEST__?.read() ?? null

  if (failure) {
    return { readiness: { ...failure, test }, startedMs }
  }

  const story = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story
  const parameters = story?.parameters?.a11y
  const isOff = parameters?.disable === true || parameters?.test === "off" || story?.storyGlobals?.a11y?.manual === true

  return {
    readiness: { status: "ready", accessibility: { enabled: !isOff, strict: parameters?.test === "error" }, test },
    startedMs
  }
}

/**
 * Returns why the story broke, or null. Storybook can say that a story finished while a part of it still loads. If that part
 * then breaks, Storybook shows its error in place of the story.
 */
export const readFailure = (): StoryFailure | null => globalThis.__REFRACTO__?.failure ?? null

/** When a page counts as still. */
export interface Stillness {
  /** How long it has to stay the same. */
  quietMs: number
  /**
   * How often to look before giving up on a page that never stops changing, such as one with a clock. This counts looks
   * instead of time, because a slow computer can need longer to load a page's pictures.
   */
  mostLooks: number
}

/** Whether a page came to rest in time. If it didn't, `waitingFor` is the stabilizer that wasn't done yet. */
export type Rest = { isStill: true } | { isStill: false; waitingFor: string | null }

/**
 * Waits until the page has stopped changing and loading files. A story can finish before its component has shown what it
 * loaded, so its pictures may not even be on the page yet.
 */
export async function waitUntilStill(options: Stillness & { timeoutMs: number }): Promise<Rest> {
  const { quietMs, mostLooks, timeoutMs } = options
  const mostBusyMs = 1000
  const stabilizers = globalThis.__REFRACTO_STABILIZERS__
  // Not the page's own, because a story can leave a fake clock on that never moves again.
  const clock: BrowserClock = globalThis.__REFRACTO_CLOCK__
  let changedAt = clock.now()
  let hasNewContent = false

  const noteChange = () => {
    changedAt = clock.now()
    hasNewContent = true
  }

  const mutations = new MutationObserver(noteChange)
  const files = new PerformanceObserver(noteChange)

  async function nextFrames() {
    for (let frame = 0; frame < 2; frame += 1) {
      await clock.nextFrame()
    }
  }

  async function settle(): Promise<Rest> {
    for (let look = 1; ; look += 1) {
      hasNewContent = false
      await stabilizers?.run("whenFinished")
      await nextFrames()
      // A framework can spend a while on the next version of the page before any of it shows up.
      await clock.untilIdle(mostBusyMs)
      const unchangedMs = clock.now() - changedAt

      // On a busy page, a look can take longer than the quiet time. The stabilizers haven't seen what appeared during it,
      // such as a picture that still has to load.
      if ((unchangedMs >= quietMs && !hasNewContent) || look === mostLooks) {
        return { isStill: true }
      }

      await clock.wait(quietMs - unchangedMs)
    }
  }

  mutations.observe(document, { attributes: true, characterData: true, childList: true, subtree: true })
  files.observe({ type: "resource" })

  try {
    return await Promise.race([
      settle(),
      // Like the time limit of the story, this one has to stay out of the stabilizers' sight.
      new Promise<Rest>((resolve) =>
        AbortSignal.timeout(timeoutMs).addEventListener("abort", () =>
          resolve({ isStill: false, waitingFor: stabilizers?.current() ?? null })
        )
      )
    ])
  } finally {
    mutations.disconnect()
    files.disconnect()
  }
}

/**
 * Lets the stabilizers get the page ready for its picture. Returns false if the story changed in the meantime. The page
 * then goes back to waiting, unless this is the last attempt.
 */
export async function drawStory(isLastAttempt: boolean): Promise<boolean> {
  const stabilizers = globalThis.__REFRACTO_STABILIZERS__
  let didChange = false

  const observer = new MutationObserver(() => {
    didChange = true
  })

  observer.observe(document, { attributes: true, characterData: true, childList: true, subtree: true })

  /** Forgets what a stabilizer changes on the page itself. Only the story's own changes count. */
  function withoutOwnChanges<T>(start: () => T): T {
    didChange ||= observer.takeRecords().length > 0
    const result = start()
    observer.takeRecords()

    return result
  }

  await stabilizers?.run("beforePicture", withoutOwnChanges)
  const hasChanged = didChange || observer.takeRecords().length > 0 || stabilizers?.areStill() === false
  observer.disconnect()

  if (hasChanged && !isLastAttempt) {
    await stabilizers?.run("whenChanged")
  }

  return !hasChanged
}

/** Hashes everything on the page that axe reads, except the pixels. */
export async function fingerprintPage(): Promise<PageFingerprint> {
  await globalThis.__REFRACTO_STABILIZERS__?.run("beforeAccessibilityCheck")
  const parts: string[] = []
  let isPartial = false

  function addStyles(sheets: Iterable<CSSStyleSheet>) {
    for (const sheet of sheets) {
      try {
        for (const rule of sheet.cssRules) {
          parts.push(rule.cssText)
        }
      } catch {
        isPartial = true
      }
    }
  }

  function addNode(node: Node) {
    if (node instanceof Text) {
      parts.push(node.data)

      return
    }

    // Axe doesn't read scripts or links to files. Their names change with every edit to the Storybook's code.
    if (!(node instanceof Element) || node instanceof HTMLScriptElement || node instanceof HTMLLinkElement) {
      return
    }

    isPartial ||= node instanceof HTMLIFrameElement
    parts.push(`<${node.tagName}`)

    for (const attribute of node.attributes) {
      parts.push(`${attribute.name}=${attribute.value}`)
    }

    if (node instanceof HTMLInputElement) {
      parts.push(`checked=${node.checked}`, `indeterminate=${node.indeterminate}`)
    }

    if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) {
      parts.push(`value=${node.value}`)
    }

    if (node.shadowRoot) {
      parts.push("#shadow")
      addStyles(node.shadowRoot.styleSheets)
      addStyles(node.shadowRoot.adoptedStyleSheets)
      node.shadowRoot.childNodes.forEach(addNode)
    }

    node.childNodes.forEach(addNode)
    parts.push(">")
  }

  addStyles(document.styleSheets)
  addStyles(document.adoptedStyleSheets)
  addNode(document.documentElement)

  const settings = JSON.stringify(
    globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story?.parameters?.a11y ?? null,
    <Value>(_key: string, value: Value) => {
      if (value instanceof Node) {
        isPartial = true

        return null
      }

      return value instanceof Function || value instanceof RegExp ? String(value) : value
    }
  )

  parts.push(settings)

  // The address of the engine's web server has a different port in every run.
  const text = parts.join("\u0001").replaceAll(location.origin, "")
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")

  return { hash, isPartial }
}

/** Runs axe with the story's own settings, the same way Storybook's accessibility addon does. */
export async function runAxe(): Promise<PageCheck> {
  await globalThis.__REFRACTO_STABILIZERS__?.run("beforeAccessibilityCheck")
  const htmlLimit = 500
  const parameters = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story?.parameters?.a11y ?? {}
  const { config, context, options } = parameters

  const isScope = (value: typeof context): value is AccessibilityScope =>
    value instanceof Object && ("include" in value || "exclude" in value)

  const scope = isScope(context) ? context : { include: context }
  const ownExclude = "exclude" in scope && scope.exclude ? [scope.exclude].flat() : []
  const exclude = [".sb-wrapper", "#storybook-docs", "#storybook-highlights-root", ...ownExclude]

  const passes: Record<string, number> = {}

  // Asking axe for the elements that pass makes it describe each one, which takes longer the more a story has. Its reporter
  // gets every result before that, so counting them there takes no time.
  const countPasses: AxeReporter = (results, runOptions, resolve, reject) => {
    for (const { id, passes: passing, violations: failing } of results) {
      if (passing.length > 0 && failing.length === 0) {
        passes[id] = passing.length
      }
    }

    axe.getReporter("v2")(results, runOptions, resolve, reject)
  }

  axe.reset()
  axe.configure({
    ...config,
    rules: [{ id: "region", enabled: false }, ...(config?.rules ?? [])],
    reporter: countPasses
  })

  // Axe downloads every stylesheet again for this one experimental rule, which is off by default.
  const rule = "css-orientation-lock"

  const needsStylesheets =
    options?.rules?.[rule]?.enabled === true ||
    config?.rules?.some(({ id, enabled }) => id === rule && enabled) === true ||
    JSON.stringify(options?.runOnly ?? "").includes("experimental") ||
    JSON.stringify(options?.runOnly ?? "").includes(rule)

  // Axe would wait ten seconds for a video that can't be played.
  const needsMedia = globalThis.__REFRACTO_VIDEOS__?.hasUnplayable() !== true
  const assets = [needsStylesheets && "cssom", needsMedia && "media"].filter((asset) => asset !== false)

  const { violations } = await globalThis.__REFRACTO_CLOCK__.withOwnTimers(async () =>
    axe.run(
      { include: scope.include ?? document.body, exclude },
      {
        preload: { assets },
        ...options,
        elementRef: true,
        reporter: undefined,
        resultTypes: ["violations"]
      }
    )
  )

  function measureBox(element: Element | undefined): Box | null {
    const box = element?.getBoundingClientRect()

    return box && box.width > 0 && box.height > 0
      ? [Math.round(box.left + scrollX), Math.round(box.top + scrollY), Math.round(box.width), Math.round(box.height)]
      : null
  }

  function readContrast(checks: NodeResult["any"]): ViolationElement["contrast"] {
    const data:
      | { contrastRatio?: number; expectedContrastRatio?: string; fgColor?: string; bgColor?: string }
      | null
      | undefined = checks.find(({ id }) => id.startsWith("color-contrast"))?.data

    return data?.contrastRatio && data.expectedContrastRatio && data.fgColor && data.bgColor
      ? {
          ratio: data.contrastRatio,
          required: data.expectedContrastRatio,
          foreground: data.fgColor,
          background: data.bgColor
        }
      : null
  }

  return {
    passes,
    violations: violations.map(({ id, impact, help, helpUrl, tags, nodes }) => ({
      rule: id,
      impact: impact ?? "unknown",
      help,
      helpUrl,
      tags,
      elements: nodes.map(({ target, html, element, any, all, none }) => ({
        target,
        html: html.slice(0, htmlLimit),
        message: [...any, ...all, ...none][0]?.message ?? "",
        box: measureBox(element),
        contrast: readContrast(any)
      }))
    }))
  }
}

/** Draws a PNG smaller, and returns it as WebP. Both are Base64 text, because that is what Playwright can pass on fast. */
export async function shrinkPicture({ png, width }: { png: string; width: number }): Promise<string> {
  const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0))
  const picture = await createImageBitmap(new Blob([bytes]))
  const canvas = new OffscreenCanvas(width, Math.max(1, Math.round((picture.height * width) / picture.width)))
  const context = canvas.getContext("2d")!
  context.imageSmoothingQuality = "high"
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  const preview = await canvas.convertToBlob({ type: "image/webp", quality: 0.8 })

  if (preview.type !== "image/webp") {
    return ""
  }

  const reader = new FileReader()

  return new Promise((resolve, reject) => {
    reader.addEventListener("load", () =>
      resolve((reader.result instanceof ArrayBuffer ? "" : (reader.result ?? "")).split(",")[1]!)
    )
    reader.addEventListener("error", () => reject(reader.error ?? new Error("The browser couldn't read the picture.")))
    reader.readAsDataURL(preview)
  })
}
