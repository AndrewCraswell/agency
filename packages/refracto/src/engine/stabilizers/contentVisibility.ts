import type { Stabilizer } from "../../contracts/stabilizer.ts"

declare global {
  /** The elements that Refracto draws although nobody has scrolled to them, and the style that does it. */
  var __REFRACTO_DRAWN__: { elements: Set<Element>; style: CSSStyleSheet } | undefined
}

/**
 * Draws what has `content-visibility: auto`, wherever it is on the page. The browser leaves its content out until someone
 * scrolls there, but a picture shows the whole page at once. Asking about content that is left out is also slow: the
 * browser can lay out the page again for every element that Refracto measures.
 */
export const contentVisibility: Stabilizer = {
  beforePage() {
    // `auto` also cuts off what sticks out of the element, and that has to stay so.
    const style = new CSSStyleSheet()
    style.replaceSync(
      ["", "inline-size", "size"]
        .map(
          (size) =>
            `[data-refracto-drawn="${size}"] { content-visibility: visible !important; contain: ${size} layout style paint !important }`
        )
        .join("\n")
    )

    const elements = new Set<Element>()
    globalThis.__REFRACTO_DRAWN__ = { elements, style }

    const skipped = new Set<Element>()
    // The browser's own. A story can replace it with a fake clock, and that may never get to the next frame.
    const waitForFrame = window.requestAnimationFrame.bind(window)

    /** Reads all of them before it changes any, or the browser would work out the styles again for each one. */
    function drawSkipped() {
      const found = [...skipped].flatMap((element) => {
        const { contain, contentVisibility } = getComputedStyle(element)
        const size = /inline-size|size|strict/.exec(contain)?.[0].replace("strict", "size") ?? ""

        // By now, the story may want something else.
        return contentVisibility === "auto" ? [{ element, size }] : []
      })

      skipped.clear()

      for (const { element, size } of found) {
        const root = element.getRootNode()

        // Each shadow root needs the style, too. Libraries for web components replace all styles of theirs at the start.
        if ((root instanceof Document || root instanceof ShadowRoot) && !root.adoptedStyleSheets.includes(style)) {
          root.adoptedStyleSheets.push(style)
        }

        element.setAttribute("data-refracto-drawn", size)
        elements.add(element)
      }
    }

    function noteSkipped(event: Event) {
      if (
        !(event instanceof ContentVisibilityAutoStateChangeEvent && event.skipped && event.target instanceof Element)
      ) {
        return
      }

      if (skipped.size === 0) {
        waitForFrame(drawSkipped)
      }

      skipped.add(event.target)
    }

    const watch = (root: Document | ShadowRoot) =>
      root.addEventListener("contentvisibilityautostatechange", noteSkipped, true)

    watch(document)

    // The event doesn't leave its shadow root.
    const { value: attachShadow } = Object.getOwnPropertyDescriptor(Element.prototype, "attachShadow") ?? {}

    if (!(attachShadow instanceof Function)) {
      return
    }

    Element.prototype.attachShadow = function (...args) {
      const root: ShadowRoot = attachShadow.apply(this, args)
      watch(root)

      return root
    }
  },
  /** A story can hide such content later. Without Refracto's style, each element says what the story wants now. */
  whenFinished() {
    const drawn = globalThis.__REFRACTO_DRAWN__

    if (!drawn || drawn.elements.size === 0) {
      return
    }

    drawn.style.disabled = true
    const others = [...drawn.elements].filter((element) => getComputedStyle(element).contentVisibility !== "auto")
    drawn.style.disabled = false

    for (const element of others) {
      element.removeAttribute("data-refracto-drawn")
      drawn.elements.delete(element)
    }
  }
}
