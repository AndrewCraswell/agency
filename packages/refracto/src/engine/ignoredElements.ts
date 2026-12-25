import type { Page } from "playwright"
import type { Box } from "../contracts/runRecord.ts"
import { tidyAreas } from "./ignoredAreas.ts"

/** Marks an element whose content changes by itself. React writes `data-refracto-ignore={false}` as `"false"`. */
const IGNORED_ELEMENTS = '[data-refracto-ignore]:not([data-refracto-ignore="false"]), .refracto-ignore'

declare global {
  /** Set while marked elements are hidden. */
  var __REFRACTO_SHOW_IGNORED__: (() => void) | undefined
}

/** The marked elements of one capture. */
export interface IgnoredCapture {
  areas: readonly Box[]
  /** The picture without them. */
  image: Uint8Array
}

/**
 * Takes another picture of a story without its marked elements. That one stays the same whatever they show, so it can
 * always be drawn again to compare with. Returns null when the story marks nothing that can be seen.
 */
export async function captureWithoutIgnored(
  page: Page,
  takePicture: () => Promise<Uint8Array>,
  selector = IGNORED_ELEMENTS
): Promise<IgnoredCapture | null> {
  const areas = tidyAreas(await page.evaluate(hideIgnoredElements, selector))

  if (areas.length === 0) {
    return null
  }

  const image = await takePicture()
  await page.evaluate(() => globalThis.__REFRACTO_SHOW_IGNORED__?.())

  return { areas, image }
}

/**
 * Makes marked elements invisible without moving anything, and returns the parts of the page that they covered, in
 * fractions of pixels. Leaves out what couldn't be seen anyway. No element changes, so a story that watches its own page
 * doesn't notice.
 *
 * Playwright sends this function to the browser as text. It can't use anything from outside its own body, except types.
 */
function hideIgnoredElements(selector: string): Box[] {
  interface Edges {
    left: number
    top: number
    right: number
    bottom: number
  }

  /** What is visible of an element depends on its position. A menu can stick out of a box that cuts off its other content. */
  interface Windows {
    flow: Edges
    absolute: Edges
    fixed: Edges
  }

  /** What an element gets from the one that it is drawn in. */
  interface Surroundings {
    windows: Windows
    isIgnored: boolean
    /** The one around it is invisible, and so is everything drawn in it. */
    isHidden: boolean
  }

  type Root = Document | ShadowRoot

  const found: Edges[] = []
  /** The style rules that hide elements, for each root that needs them. */
  const rules = new Map<Root, { selector: string; style: string }[]>()

  const isUsed = (root: Root): boolean =>
    root.querySelector(selector) !== null ||
    [...root.querySelectorAll("*")].some(({ shadowRoot }) => shadowRoot !== null && isUsed(shadowRoot))

  // Most stories mark nothing, and shouldn't have to wait.
  if (!isUsed(document)) {
    return []
  }

  const cut = (edges: Edges, visible: Edges): Edges => ({
    left: Math.max(edges.left, visible.left),
    top: Math.max(edges.top, visible.top),
    right: Math.min(edges.right, visible.right),
    bottom: Math.min(edges.bottom, visible.bottom)
  })

  const isInside = (inner: Edges, outer: Edges) =>
    inner.left >= outer.left && inner.top >= outer.top && inner.right <= outer.right && inner.bottom <= outer.bottom

  function add(edges: Edges) {
    // Text that is only for screen readers is usually one pixel large.
    const isVisible = edges.right - edges.left > 1 && edges.bottom - edges.top > 1

    if (isVisible && !found.some((other) => isInside(edges, other))) {
      found.push(edges)
    }
  }

  /** Lists what is drawn in an element. That isn't its own content when it has a shadow root, or is a slot that is used. */
  function listContent(element: Element): Node[] {
    const slotted = element instanceof HTMLSlotElement ? element.assignedNodes() : []

    return slotted.length > 0 ? slotted : [...(element.shadowRoot ?? element).childNodes]
  }

  /** Text that wraps has one box for each line. */
  function measureText(text: Text): Iterable<Edges> {
    const range = document.createRange()
    range.selectNodeContents(text)

    return text.data.trim() === "" ? [] : range.getClientRects()
  }

  function selectWindow({ position }: CSSStyleDeclaration, windows: Windows): Edges {
    if (position === "fixed") {
      return windows.fixed
    }

    return position === "absolute" ? windows.absolute : windows.flow
  }

  /** Whether even fixed elements inside this one are placed relative to it. */
  function holdsFixedElements(style: CSSStyleDeclaration): boolean {
    const effects = ["transform", "translate", "scale", "rotate", "perspective", "filter", "backdropFilter"] as const

    return effects.some((effect) => style[effect] !== "none") || /paint|layout|strict|content/.test(style.contain)
  }

  function findInnerWindows(element: Element, style: CSSStyleDeclaration, windows: Windows): Windows {
    const visible = selectWindow(style, windows)
    // The browser gives the overflow of these two to the whole window instead.
    const isPage = element === document.documentElement || element === document.body
    const flow = !isPage && style.overflow !== "visible" ? cut(element.getBoundingClientRect(), visible) : visible
    const holdsFixed = holdsFixedElements(style)

    return {
      flow,
      absolute: holdsFixed || style.position !== "static" ? flow : windows.absolute,
      fixed: holdsFixed ? flow : windows.fixed
    }
  }

  function addRule(root: Root, rule: { selector: string; style: string }) {
    const list = rules.get(root) ?? []
    rules.set(root, list)
    list.push(rule)
  }

  /** Describes where an element is, because an attribute to find it by would be a change that the story can see. */
  function describePlace(element: Element): string {
    const { parentNode } = element
    const place = `:nth-child(${[...(parentNode?.children ?? [])].indexOf(element) + 1})`

    if (parentNode instanceof Element) {
      return `${describePlace(parentNode)} > ${place}`
    }

    return parentNode instanceof ShadowRoot ? `:host > ${place}` : ":root"
  }

  function hide(element: Element, { visibility }: CSSStyleDeclaration, hasBox: boolean) {
    const root = element.getRootNode()

    if (root instanceof Document || root instanceof ShadowRoot) {
      addRule(root, {
        selector: describePlace(element),
        // Opacity does nothing without a box, so text there needs the other one. Elements inherit that, and one that isn't
        // visible loses the focus. So those keep their own.
        style: hasBox ? `opacity: 0 !important; visibility: ${visibility} !important` : "visibility: hidden !important"
      })
    }
  }

  function visit(element: Element, around: Surroundings) {
    const style = getComputedStyle(element)
    const hasBox = style.display !== "contents"
    const isMarked = element.matches(selector)
    const isIgnored = around.isIgnored || isMarked
    // An open dialog is drawn above the page, on its own.
    const isHidden = around.isHidden && !element.matches(":modal, :popover-open, :fullscreen")

    // A rule for all marked elements hides the others.
    if (isIgnored && !isHidden && (around.isIgnored || !hasBox)) {
      hide(element, style, hasBox)
    }

    if (hasBox && !element.checkVisibility({ opacityProperty: true })) {
      return
    }

    const visible = hasBox ? selectWindow(style, around.windows) : around.windows.flow
    const isShown = isIgnored && style.visibility === "visible"

    const inner: Surroundings = {
      windows: hasBox ? findInnerWindows(element, style, around.windows) : around.windows,
      isIgnored,
      isHidden: isHidden || (isIgnored && hasBox)
    }

    for (const box of isShown ? element.getClientRects() : []) {
      add(cut(box, visible))
    }

    for (const node of listContent(element)) {
      if (node instanceof Element) {
        visit(node, inner)
      } else if (node instanceof Text && isShown && !hasBox) {
        for (const line of measureText(node)) {
          add(cut(line, visible))
        }
      }
    }
  }

  function hideMarked(root: Root) {
    if (root.querySelector(selector)) {
      // This also hides what the story adds until the picture is taken.
      addRule(root, { selector: `:is(${selector}), :is(${selector}) *`, style: "opacity: 0 !important" })
    }

    for (const { shadowRoot } of root.querySelectorAll("*")) {
      if (shadowRoot) {
        hideMarked(shadowRoot)
      }
    }
  }

  /** Applies the rules, and returns a function that takes them away again. */
  function applyRules(): () => void {
    const sheets = [...rules].map(([root, list]) => ({ root, list, sheet: new CSSStyleSheet() }))

    for (const { root, list, sheet } of sheets) {
      sheet.replaceSync(
        list.map((rule) => `${rule.selector} { ${rule.style}; transition: none !important }`).join("\n")
      )
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
    }

    return () => {
      // Everything reappears while transitions are still off. Otherwise, it could fade in while axe reads its colors.
      for (const { sheet } of sheets) {
        sheet.replaceSync("* { transition: none !important }")
      }

      for (const element of sheets.flatMap(({ root }) => [...root.querySelectorAll("*")])) {
        getComputedStyle(element).getPropertyValue("opacity")
      }

      for (const { root, sheet } of sheets) {
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter((other) => other !== sheet)
      }
    }
  }

  const { scrollWidth, scrollHeight } = document.documentElement

  const page: Edges = {
    left: -scrollX,
    top: -scrollY,
    right: scrollWidth - scrollX,
    bottom: scrollHeight - scrollY
  }

  const windows = { flow: page, absolute: page, fixed: page }

  hideMarked(document)
  visit(document.documentElement, { windows, isIgnored: false, isHidden: false })

  if (found.length > 0) {
    const showAgain = applyRules()
    globalThis.__REFRACTO_SHOW_IGNORED__ = () => {
      showAgain()
      globalThis.__REFRACTO_SHOW_IGNORED__ = undefined
    }
  }

  return found.map(({ left, top, right, bottom }) => [left + scrollX, top + scrollY, right - left, bottom - top])
}
