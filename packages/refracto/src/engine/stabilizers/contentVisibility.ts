import type { Stabilizer } from "../../contracts/stabilizer.ts"

/**
 * Draws what has `content-visibility: auto`, wherever it is on the page. The browser leaves its content out until someone
 * scrolls there, but a picture shows the whole page at once. Asking about content that is left out is also slow: the
 * browser can lay out the page again for every element that Refracto measures.
 */
export const contentVisibility: Stabilizer = {
  beforePage() {
    const skipped = new Set<HTMLElement | SVGElement>()
    // The browser's own. A story can replace it with a fake clock, and that may never get to the next frame.
    const waitForFrame = window.requestAnimationFrame.bind(window)

    /** Reads all of them before it changes any, or the browser would work out the styles again for each one. */
    function drawSkipped() {
      const found = [...skipped].map((element) => ({ element, contain: getComputedStyle(element).contain }))
      skipped.clear()

      for (const { element, contain } of found) {
        // `auto` also cuts off what sticks out of the element, and that has to stay so.
        const size = /inline-size|size|strict/.exec(contain)?.[0].replace("strict", "size") ?? ""
        element.style.setProperty("contain", `${size} layout style paint`.trim(), "important")
        element.style.setProperty("content-visibility", "visible", "important")
      }
    }

    function noteSkipped(event: Event) {
      const { target } = event
      const isElement = target instanceof HTMLElement || target instanceof SVGElement

      if (!(event instanceof ContentVisibilityAutoStateChangeEvent) || !event.skipped || !isElement) {
        return
      }

      if (skipped.size === 0) {
        waitForFrame(drawSkipped)
      }

      skipped.add(target)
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
  }
}
