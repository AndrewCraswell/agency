import type { AxeReporter, AxeResults, ContextProp, NodeResult, RunOptions, Spec } from "axe-core"
import type { Box, FailureReason, Violation, ViolationElement } from "../contracts/runRecord.ts"
import type { StillVideos } from "./stillVideos.ts"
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

type StoryFailure = Omit<Extract<StoryReadiness, { status: "failed" }>, "test">

declare global {
  var __STORYBOOK_ADDONS_CHANNEL__: StorybookChannel | undefined
  var __STORYBOOK_PREVIEW__:
    | {
        currentRender?: {
          story?: {
            parameters?: { a11y?: AccessibilityParameters }
            playFunction?: unknown
            storyGlobals?: { a11y?: { manual?: boolean } }
          }
        }
      }
    | undefined
  var __REFRACTO__: { finished: Promise<StoryFailure | null>; url: string; curtain: CSSStyleSheet } | undefined
  var __REFRACTO_VIDEOS__: StillVideos | undefined
  var axe: {
    configure(spec: Spec): void
    getReporter(name: "v2"): AxeReporter
    reset(): void
    run(context: unknown, options: RunOptions): Promise<AxeResults>
  }
}

/**
 * Runs before any of the page's own scripts. Makes time and randomness repeatable, holds back the pictures, and listens
 * for the story to finish.
 */
export function preparePage(startTime: number) {
  const isStory = window.top === window

  if (isStory) {
    sessionStorage.clear()
  }

  // `new Date()` always gives the same moment, so displayed dates never change. `Date.now()` counts up from it, because
  // debounce helpers use it to measure time and would wait forever if it stood still.
  const RealDate = Date
  const now = () => startTime + Math.floor(performance.now())

  globalThis.Date = new Proxy(RealDate, {
    apply: () => new RealDate(startTime).toString(),
    construct: (target, args, newTarget) => Reflect.construct(target, args.length > 0 ? args : [startTime], newTarget),
    get: (target, key) => (key === "now" ? now : Reflect.get(target, key))
  })

  function createRandom() {
    let seed = 1

    return () => {
      seed = (seed * 16_807) % 2_147_483_647

      return (seed - 1) / 2_147_483_646
    }
  }

  // Generated IDs mostly come from `crypto`. It has numbers of its own, so using it doesn't change what a story draws.
  Math.random = createRandom()
  const nextRandom = createRandom()

  crypto.getRandomValues = (array) => {
    if (array) {
      const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
      bytes.forEach((_byte, index) => (bytes[index] = nextRandom() * 256))
    }

    return array
  }
  crypto.randomUUID = () => {
    const digits = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("")

    return `${digits.slice(0, 8)}-${digits.slice(8, 12)}-4${digits.slice(13, 16)}-a${digits.slice(17, 20)}-${digits.slice(20)}`
  }

  if (!isStory) {
    return
  }

  // Storybook waits a fixed 100 ms for animations unless it sees the name of its own test runner. With the name, it pauses
  // them instead.
  const userAgent = `${navigator.userAgent} (StorybookTestRunner@refracto)`
  Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => userAgent })

  // With reduced motion, Fluent slides a panel in within 1 ms. The browser still shows how that starts for one frame, and a
  // play function can open a menu in that frame. The menu is then placed beside a panel that hasn't arrived, and stays
  // there. So an animation that is over by the next frame shows its end from the start. Its time and its events stay the
  // same, because components wait for them.
  const frameMs = 1000 / 60

  Element.prototype.animate = new Proxy(Element.prototype.animate, {
    apply(animate, element: Element, args: Parameters<Element["animate"]>) {
      const animation = Reflect.apply(animate, element, args)
      // Chromium returns no animation for an element of a frame that is gone.
      const effect = animation?.effect
      const timing = effect?.getComputedTiming()
      // One that runs backward, in part, or is cut short ends somewhere else.
      const endsAtLastKeyframe =
        timing?.direction === "normal" &&
        timing.iterationStart === 0 &&
        timing.iterations === 1 &&
        timing.endDelay === 0

      if (endsAtLastKeyframe && Number(timing.endTime) <= frameMs) {
        effect?.updateTiming({ easing: "steps(1, jump-start)" })
      }

      return animation
    }
  })

  // When a page shows one picture at two sizes, Chromium shrinks the copy it already has instead of the original. The
  // result then depends on which size it drew first. So no picture is drawn until `drawStory` lets it draw them all in
  // the page's order. Play functions can't tell, because the image keeps its box and stays visible.
  const curtain = new CSSStyleSheet()
  curtain.replaceSync("img { object-position: -100000px 0 !important }")
  document.adoptedStyleSheets.push(curtain)

  const { promise: finished, resolve: finish } = Promise.withResolvers<StoryFailure | null>()
  globalThis.__REFRACTO__ = { finished, url: location.href, curtain }

  const describe = (error: { message?: string; name?: string } | undefined) =>
    error?.message ?? error?.name ?? "The story gave no details."

  function listen(channel: StorybookChannel) {
    const fail = (reason: FailureReason, message: string) => finish({ status: "failed", reason, message })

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

/** Waits for the story to render and its play function to finish. */
export async function waitForStory({ url, timeoutMs }: { url: string; timeoutMs: number }): Promise<StoryReadiness> {
  const refracto = globalThis.__REFRACTO__

  // The address that the page was opened with, because a story may change its own with `history.pushState`.
  if (refracto?.url !== url) {
    return { status: "left" }
  }

  const timedOut = new Promise<StoryFailure>((resolve) =>
    setTimeout(
      () =>
        resolve({
          status: "failed",
          reason: "timeout",
          message: `The story didn't finish within ${timeoutMs / 1000} seconds.`
        }),
      timeoutMs
    )
  )

  const failure = await Promise.race([refracto.finished, timedOut])
  const test = globalThis.__REFRACTO_TEST__?.read() ?? null

  if (failure) {
    return { ...failure, test }
  }

  const story = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story
  const parameters = story?.parameters?.a11y
  const isOff = parameters?.disable === true || parameters?.test === "off" || story?.storyGlobals?.a11y?.manual === true

  return { status: "ready", accessibility: { enabled: !isOff, strict: parameters?.test === "error" }, test }
}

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

/**
 * Waits until the page has stopped changing and loading files. A story can finish before its component has shown what it
 * loaded, so its pictures may not even be on the page yet. Returns false if fonts or images are still loading after the
 * timeout.
 */
export async function waitUntilStill(options: Stillness & { timeoutMs: number }): Promise<boolean> {
  const { quietMs, mostLooks, timeoutMs } = options
  const mostBusyMs = 1000
  let changedAt = performance.now()
  const noteChange = () => {
    changedAt = performance.now()
  }
  const mutations = new MutationObserver(noteChange)
  const files = new PerformanceObserver(noteChange)

  function findPictures(root: Document | ShadowRoot): Element[] {
    const nested = [...root.querySelectorAll("*")].flatMap((element) =>
      element.shadowRoot ? findPictures(element.shadowRoot) : []
    )

    return [...root.querySelectorAll("img, video"), ...nested]
  }

  async function loadImage(image: HTMLImageElement) {
    // A lazy image below the fold would otherwise start loading during the screenshot.
    if (image.loading !== "eager") {
      image.loading = "eager"
    }

    // A broken image is part of how the story looks, so it doesn't fail the capture.
    await image.decode().catch(() => undefined)
  }

  async function loadAssets() {
    await document.fonts.ready
    await Promise.all(
      findPictures(document).map((picture) => {
        if (picture instanceof HTMLVideoElement) {
          return globalThis.__REFRACTO_VIDEOS__?.hold(picture)
        }

        return picture instanceof HTMLImageElement ? loadImage(picture) : undefined
      })
    )
  }

  /**
   * For test runners, Storybook plays every animation backwards and pauses it, which shows its last frame. Playwright
   * finishes it right before the screenshot, and would then show its first frame instead. So this gives every animation
   * its own direction back. They stay paused, because finishing them any earlier can change a pixel.
   */
  function restoreDirections() {
    for (const { sheet } of document.head.querySelectorAll("style")) {
      const rule = sheet?.cssRules[0]

      if (
        rule instanceof CSSStyleRule &&
        rule.selectorText.startsWith("*") &&
        rule.style.animationDirection === "reverse" &&
        rule.style.animationPlayState === "paused"
      ) {
        rule.style.removeProperty("animation-direction")
      }
    }
  }

  /** Components also use animations as timers, for example for how long a message stays open. Those change nothing. */
  function isTimer({ effect }: Animation): boolean {
    const keyframes = effect instanceof KeyframeEffect ? effect.getKeyframes() : []
    const styles = keyframes.map(({ offset: _offset, computedOffset: _computed, easing: _easing, ...style }) =>
      JSON.stringify(style)
    )

    return new Set(styles).size === 1
  }

  /**
   * Jumps to the end of every animation that has one. What a component does afterward is then part of the picture. Timers
   * stop instead, or a message would close before its picture is taken.
   */
  function finishAnimations() {
    for (const animation of document.getAnimations()) {
      if (isTimer(animation)) {
        // Playwright also finishes animations before a screenshot, even paused ones. It leaves out those at this speed.
        animation.playbackRate = 0
      } else if (animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime)) {
        animation.finish()
      }
    }
  }

  async function nextFrames() {
    for (let frame = 0; frame < 2; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  }

  /** A framework can spend a while on the next version of the page before any of it shows up. */
  async function untilIdle() {
    await new Promise((resolve) => requestIdleCallback(resolve, { timeout: mostBusyMs }))
  }

  async function settle() {
    for (let look = 1; ; look += 1) {
      finishAnimations()
      await loadAssets()
      await nextFrames()
      await untilIdle()
      const unchangedMs = performance.now() - changedAt

      if (unchangedMs >= quietMs || look === mostLooks) {
        return true
      }

      await new Promise((resolve) => setTimeout(resolve, quietMs - unchangedMs))
    }
  }

  mutations.observe(document, { attributes: true, characterData: true, childList: true, subtree: true })
  files.observe({ type: "resource" })
  restoreDirections()

  try {
    return await Promise.race([
      settle(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs))
    ])
  } finally {
    mutations.disconnect()
    files.disconnect()
  }
}

/**
 * Draws the pictures that `preparePage` held back, and everything else again. What the browser drew while the page was
 * changing can differ by one step of color in a few pixels, at the ends of lines and text. The style touches every element
 * and changes nothing visible.
 *
 * Returns false if the story changed in the meantime. Its pictures are then hidden again, unless this is the last attempt.
 */
export async function drawStory(isLastAttempt: boolean): Promise<boolean> {
  const curtain = globalThis.__REFRACTO__?.curtain
  const videos = globalThis.__REFRACTO_VIDEOS__
  const style = new CSSStyleSheet()
  style.replaceSync("* { caret-color: transparent !important }")
  let didChange = false
  const observer = new MutationObserver(() => {
    didChange = true
  })
  observer.observe(document, { attributes: true, characterData: true, childList: true, subtree: true })

  async function nextFrames() {
    for (let frame = 0; frame < 2; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  }

  videos?.lock()
  document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter((sheet) => sheet !== curtain), style]
  await nextFrames()
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== style)
  await nextFrames()
  const hasChanged = didChange || observer.takeRecords().length > 0 || videos?.areStill() === false
  observer.disconnect()

  if (hasChanged && curtain && !isLastAttempt) {
    document.adoptedStyleSheets.push(curtain)
  }

  return !hasChanged
}

/** Hashes everything on the page that axe reads, except the pixels. */
export async function fingerprintPage(): Promise<PageFingerprint> {
  globalThis.__REFRACTO_VIDEOS__?.release()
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
    (_key, value: unknown) => {
      if (value instanceof Node) {
        isPartial = true
        return null
      }

      return typeof value === "function" || value instanceof RegExp ? String(value) : value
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
  globalThis.__REFRACTO_VIDEOS__?.release()
  const htmlLimit = 500
  const parameters = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story?.parameters?.a11y ?? {}
  const { config, context, options } = parameters
  const isScope = (value: typeof context): value is AccessibilityScope =>
    typeof value === "object" && ("include" in value || "exclude" in value)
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

  const { violations } = await axe.run(
    { include: scope.include ?? document.body, exclude },
    {
      preload: { assets },
      ...options,
      elementRef: true,
      reporter: undefined,
      resultTypes: ["violations"]
    }
  )

  function measureBox(element: Element | undefined): Box | null {
    const box = element?.getBoundingClientRect()

    return box && box.width > 0 && box.height > 0
      ? [Math.round(box.left + scrollX), Math.round(box.top + scrollY), Math.round(box.width), Math.round(box.height)]
      : null
  }

  function readContrast(checks: NodeResult["any"]): ViolationElement["contrast"] {
    const data = checks.find(({ id }) => id.startsWith("color-contrast"))?.data as
      | { contrastRatio?: number; expectedContrastRatio?: string; fgColor?: string; bgColor?: string }
      | null
      | undefined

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
  const reader = new FileReader()

  return new Promise((resolve, reject) => {
    reader.addEventListener("load", () => resolve(String(reader.result).split(",")[1]!))
    reader.addEventListener("error", () => reject(reader.error ?? new Error("The browser couldn't read the picture.")))
    reader.readAsDataURL(preview)
  })
}
