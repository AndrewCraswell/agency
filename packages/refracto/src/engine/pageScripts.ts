import type { AxeResults, ContextProp, NodeResult, RunOptions, Spec } from "axe-core"
import type { Box, FailureReason, Violation, ViolationElement } from "../contracts/runRecord.ts"

/*
 * Playwright sends these functions to the browser as text. They can't use anything from outside their own body, except
 * types.
 */

export type StoryReadiness =
  | { status: "ready"; accessibility: { enabled: boolean; strict: boolean } }
  | { status: "failed"; reason: FailureReason; message: string }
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

type StoryFailure = Extract<StoryReadiness, { status: "failed" }>

declare global {
  var __STORYBOOK_ADDONS_CHANNEL__: StorybookChannel | undefined
  var __STORYBOOK_PREVIEW__:
    | {
        currentRender?: {
          story?: {
            parameters?: { a11y?: AccessibilityParameters }
            storyGlobals?: { a11y?: { manual?: boolean } }
          }
        }
      }
    | undefined
  var __REFRACTO__: { finished: Promise<StoryFailure | null>; url: string } | undefined
  var axe: {
    configure(spec: Spec): void
    reset(): void
    run(context: unknown, options: RunOptions): Promise<AxeResults>
  }
}

/** Runs before any of the page's own scripts. Makes time and randomness repeatable and listens for the story to finish. */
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

  let seed = 1
  Math.random = () => {
    seed = (seed * 16_807) % 2_147_483_647

    return (seed - 1) / 2_147_483_646
  }

  if (!isStory) {
    return
  }

  // Storybook waits a fixed 100 ms for animations unless it sees the name of its own test runner. With the name, it jumps
  // animations to their end instead.
  const userAgent = `${navigator.userAgent} (StorybookTestRunner@refracto)`
  Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => userAgent })

  const { promise: finished, resolve: finish } = Promise.withResolvers<StoryFailure | null>()
  globalThis.__REFRACTO__ = { finished, url: location.href }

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
    }
  })
}

/** Waits for the play function to finish, then for fonts and images. */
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

  function findImages(root: Document | ShadowRoot): HTMLImageElement[] {
    const nested = [...root.querySelectorAll("*")].flatMap((element) =>
      element.shadowRoot ? findImages(element.shadowRoot) : []
    )

    return [...root.querySelectorAll("img"), ...nested]
  }

  async function loadAssets() {
    await document.fonts.ready
    await Promise.all(
      findImages(document).map((image) => {
        // A lazy image below the fold would otherwise start loading during the screenshot.
        image.loading = "eager"

        // A broken image is part of how the story looks, so it doesn't fail the capture.
        return image.decode().catch(() => undefined)
      })
    )
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }

  const failure = await Promise.race([refracto.finished, timedOut])

  if (failure) {
    return failure
  }

  const assetFailure = await Promise.race([loadAssets().then(() => null), timedOut])

  if (assetFailure) {
    return { ...assetFailure, message: `The story's fonts or images didn't load within ${timeoutMs / 1000} seconds.` }
  }

  const story = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story
  const parameters = story?.parameters?.a11y
  const isOff = parameters?.disable === true || parameters?.test === "off" || story?.storyGlobals?.a11y?.manual === true

  return { status: "ready", accessibility: { enabled: !isOff, strict: parameters?.test === "error" } }
}

/** Waits until the page hasn't changed for a while. A list that opens after a short delay counts as a change. */
export async function waitForQuiet(quietMs: number): Promise<void> {
  await new Promise<void>((resolve) => {
    const finish = () => {
      mutations.disconnect()
      sizes.disconnect()
      resolve()
    }
    let timer = setTimeout(finish, quietMs)
    const restart = () => {
      clearTimeout(timer)
      timer = setTimeout(finish, quietMs)
    }
    const mutations = new MutationObserver(restart)
    mutations.observe(document, { attributes: true, characterData: true, childList: true, subtree: true })
    // An image or a font can change the layout without changing any element.
    const sizes = new ResizeObserver(restart)
    sizes.observe(document.documentElement)
  })
}

/** Hashes everything on the page that axe reads, except the pixels. */
export async function fingerprintPage(): Promise<PageFingerprint> {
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
export async function runAxe(): Promise<PageViolation[]> {
  const htmlLimit = 500
  const parameters = globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story?.parameters?.a11y ?? {}
  const { config, context, options } = parameters
  const isScope = (value: typeof context): value is AccessibilityScope =>
    typeof value === "object" && ("include" in value || "exclude" in value)
  const scope = isScope(context) ? context : { include: context }
  const ownExclude = "exclude" in scope && scope.exclude ? [scope.exclude].flat() : []
  const exclude = [".sb-wrapper", "#storybook-docs", "#storybook-highlights-root", ...ownExclude]

  axe.reset()
  axe.configure({ ...config, rules: [{ id: "region", enabled: false }, ...(config?.rules ?? [])] })

  // Axe downloads every stylesheet again for this one experimental rule, which is off by default.
  const rule = "css-orientation-lock"
  const needsStylesheets =
    options?.rules?.[rule]?.enabled === true ||
    config?.rules?.some(({ id, enabled }) => id === rule && enabled) === true ||
    JSON.stringify(options?.runOnly ?? "").includes("experimental") ||
    JSON.stringify(options?.runOnly ?? "").includes(rule)

  const { violations } = await axe.run(
    { include: scope.include ?? document.body, exclude },
    {
      ...(needsStylesheets ? {} : { preload: { assets: ["media"] } }),
      ...options,
      elementRef: true,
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

  return violations.map(({ id, impact, help, helpUrl, tags, nodes }) => ({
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
