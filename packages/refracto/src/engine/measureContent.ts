import type { Box } from "../contracts/runRecord.ts"

/**
 * Finds the part of the page that a story draws on, or returns null when it draws nothing. A small component leaves
 * most of the page empty, and a picture of it is only useful without that empty space.
 *
 * Playwright sends this function to the browser as text. It can't use anything from outside its own body, except types.
 */
export function measureContent(): Box | null {
  interface Edges {
    left: number
    top: number
    right: number
    bottom: number
  }

  const { scrollWidth, scrollHeight } = document.documentElement

  const page: Edges = {
    left: -scrollX,
    top: -scrollY,
    right: scrollWidth - scrollX,
    bottom: scrollHeight - scrollY
  }

  const pictures = "img, svg, canvas, video, iframe, input, select, textarea"
  const sides = ["Top", "Right", "Bottom", "Left"] as const

  interface Bounds {
    content: Edges | null
  }

  const bounds: Bounds = { content: null }

  // Browsers write it as `rgba(0, 0, 0, 0)`, or as `oklch(0 0 0 / 0)` in newer color spaces.
  const isTransparent = (color: string) => /^rgba\(.*, 0\)$|\/ 0\)$/.test(color)

  const cut = (edges: Edges, visible: Edges): Edges => ({
    left: Math.max(edges.left, visible.left),
    top: Math.max(edges.top, visible.top),
    right: Math.min(edges.right, visible.right),
    bottom: Math.min(edges.bottom, visible.bottom)
  })

  function add(edges: Edges, visible: Edges) {
    const { left, top, right, bottom } = cut(edges, visible)

    // Text that is only for screen readers is usually one pixel large.
    if (right - left <= 1 || bottom - top <= 1) {
      return
    }

    bounds.content = {
      left: Math.min(left, bounds.content?.left ?? left),
      top: Math.min(top, bounds.content?.top ?? top),
      right: Math.max(right, bounds.content?.right ?? right),
      bottom: Math.max(bottom, bounds.content?.bottom ?? bottom)
    }
  }

  function addText(text: Text, visible: Edges) {
    if (text.data.trim()) {
      const range = document.createRange()
      range.selectNodeContents(text)

      for (const line of range.getClientRects()) {
        add(line, visible)
      }
    }
  }

  /** Whether an element looks different from what is behind it. A page's own background isn't part of the story. */
  function isDrawn(element: Element, style: CSSStyleDeclaration, edges: Edges, backdrop: string): boolean {
    const isWholePage =
      edges.left <= page.left && edges.top <= page.top && edges.right >= page.right && edges.bottom >= page.bottom

    return (
      element.matches(pictures) ||
      (!isWholePage &&
        ((!isTransparent(style.backgroundColor) && style.backgroundColor !== backdrop) ||
          style.backgroundImage !== "none" ||
          style.boxShadow !== "none" ||
          sides.some((side) => style[`border${side}Width`] !== "0px" && !isTransparent(style[`border${side}Color`]))))
    )
  }

  function visit(element: Element, visible: Edges, backdrop: string) {
    const style = getComputedStyle(element)

    if (style.display === "none" || style.opacity === "0") {
      return
    }

    const edges = element.getBoundingClientRect()
    const isShown = style.visibility === "visible"

    if (isShown && isDrawn(element, style, edges, backdrop)) {
      add(edges, visible)
    }

    if (element instanceof SVGElement) {
      return
    }

    const window = style.overflow === "visible" || style.display === "contents" ? visible : cut(edges, visible)
    const paper = isTransparent(style.backgroundColor) ? backdrop : style.backgroundColor

    for (const node of [...(element.shadowRoot?.childNodes ?? []), ...element.childNodes]) {
      if (node instanceof Element) {
        visit(node, window, paper)
      } else if (node instanceof Text && isShown) {
        addText(node, window)
      }
    }
  }

  const backdrop = [document.body, document.documentElement]
    .map((element) => getComputedStyle(element).backgroundColor)
    .find((color) => !isTransparent(color))

  for (const element of document.body.children) {
    visit(element, page, backdrop ?? "rgb(255, 255, 255)")
  }

  // The closure above assigns it, which TypeScript can't see.
  const found = bounds.content

  if (!found) {
    return null
  }

  const left = Math.floor(found.left - page.left)
  const top = Math.floor(found.top - page.top)

  return [left, top, Math.ceil(found.right - page.left) - left, Math.ceil(found.bottom - page.top) - top]
}
