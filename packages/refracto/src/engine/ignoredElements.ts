import type { Page } from "playwright"
import type { Box } from "../contracts/runRecord.ts"
import { tidyAreas } from "./ignoredAreas.ts"

/** Marks an element whose content changes by itself. React writes `data-refracto-ignore={false}` as `"false"`. */
const IGNORED_ELEMENTS = '[data-refracto-ignore]:not([data-refracto-ignore="false"]), .refracto-ignore'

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
  const areas = tidyAreas(await page.evaluate(findIgnoredElements, selector))

  if (areas.length === 0) {
    return null
  }

  const show = await page.evaluateHandle(hideIgnoredElements, selector)
  const image = await takePicture()
  await show.evaluate((showAgain) => showAgain())

  return { areas, image }
}

/**
 * Finds the parts of the page that marked elements cover, in fractions of pixels. Leaves out what can't be seen.
 *
 * Playwright sends this function to the browser as text. It can't use anything from outside its own body, except types.
 */
function findIgnoredElements(selector: string): Box[] {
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

  const found: Edges[] = []

  const isUsed = (root: Document | ShadowRoot): boolean =>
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

  /** Lists what is drawn inside an element, which is different from its children when it has a shadow root. */
  function listContent(element: Element): Element[] {
    if (element.shadowRoot) {
      return [...element.shadowRoot.children]
    }

    const slotted = element instanceof HTMLSlotElement ? element.assignedElements() : []

    return slotted.length > 0 ? slotted : [...element.children]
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

  function visit(element: Element, windows: Windows, isParentIgnored: boolean) {
    const style = getComputedStyle(element)
    const hasBox = style.display !== "contents"

    if (hasBox && !element.checkVisibility({ opacityProperty: true })) {
      return
    }

    const isIgnored = isParentIgnored || element.matches(selector)
    const visible = selectWindow(style, windows)

    if (isIgnored && style.visibility === "visible") {
      // Text that wraps has one box for each line.
      for (const box of element.getClientRects()) {
        add(cut(box, visible))
      }
    }

    // The browser gives the overflow of these two to the whole window instead.
    const isPage = element === document.documentElement || element === document.body
    const cutsOff = hasBox && !isPage && style.overflow !== "visible"
    const flow = cutsOff ? cut(element.getBoundingClientRect(), visible) : visible
    const holdsFixed = holdsFixedElements(style)
    const inner: Windows = {
      flow,
      absolute: holdsFixed || style.position !== "static" ? flow : windows.absolute,
      fixed: holdsFixed ? flow : windows.fixed
    }

    for (const child of listContent(element)) {
      visit(child, inner, isIgnored)
    }
  }

  const { scrollWidth, scrollHeight } = document.documentElement
  const page: Edges = {
    left: -scrollX,
    top: -scrollY,
    right: scrollWidth - scrollX,
    bottom: scrollHeight - scrollY
  }

  visit(document.documentElement, { flow: page, absolute: page, fixed: page }, false)

  return found.map(({ left, top, right, bottom }) => [left + scrollX, top + scrollY, right - left, bottom - top])
}

/**
 * Makes marked elements invisible without moving anything, and returns a function that shows them again. No element
 * changes, so a story that watches its own page doesn't notice.
 *
 * Playwright sends this function to the browser as text. It can't use anything from outside its own body, except types.
 */
function hideIgnoredElements(selector: string): () => void {
  // A dialog in a marked element is drawn on its own layer, so making only the marked element invisible isn't enough.
  const ignored = `:is(${selector}), :is(${selector}) *`
  const sheet = new CSSStyleSheet()
  const roots: (Document | ShadowRoot)[] = []

  function collect(root: Document | ShadowRoot) {
    if (root.querySelector(selector)) {
      roots.push(root)
    }

    for (const { shadowRoot } of root.querySelectorAll("*")) {
      if (shadowRoot) {
        collect(shadowRoot)
      }
    }
  }

  collect(document)
  sheet.replaceSync(`${ignored} { opacity: 0 !important; transition: none !important }`)

  for (const root of roots) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
  }

  return () => {
    // The elements reappear while transitions are still off. Otherwise, they could fade in while axe reads their colors.
    sheet.replaceSync(`${ignored} { transition: none !important }`)

    for (const root of roots) {
      for (const element of root.querySelectorAll(ignored)) {
        getComputedStyle(element).getPropertyValue("opacity")
      }

      root.adoptedStyleSheets = root.adoptedStyleSheets.filter((other) => other !== sheet)
    }
  }
}
