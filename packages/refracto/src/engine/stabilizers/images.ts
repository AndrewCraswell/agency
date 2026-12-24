import type { Stabilizer } from "../../contracts/stabilizer.ts"

declare global {
  var __REFRACTO_CURTAIN__: CSSStyleSheet | undefined
}

/**
 * Loads every picture, and draws them all at once in the page's order.
 *
 * When a page shows one picture at two sizes, Chromium shrinks the copy it already has instead of the original. The result
 * then depends on which size it drew first. So no picture is drawn before the page is still. Play functions can't tell,
 * because the image keeps its box and stays visible.
 */
export const images: Stabilizer = {
  beforePage() {
    if (window.top !== window) {
      return
    }

    const curtain = new CSSStyleSheet()
    curtain.replaceSync("img { object-position: -100000px 0 !important }")
    document.adoptedStyleSheets.push(curtain)
    globalThis.__REFRACTO_CURTAIN__ = curtain
  },
  async whenFinished() {
    function findImages(root: Document | ShadowRoot): HTMLImageElement[] {
      const nested = [...root.querySelectorAll("*")].flatMap((element) =>
        element.shadowRoot ? findImages(element.shadowRoot) : []
      )

      return [...root.querySelectorAll("img"), ...nested]
    }

    async function load(image: HTMLImageElement) {
      // A lazy image below the fold would otherwise start loading during the screenshot.
      if (image.loading !== "eager") {
        image.loading = "eager"
      }

      // A broken image is part of how the story looks, so it doesn't fail the capture.
      await image.decode().catch(() => undefined)
    }

    await Promise.all(findImages(document).map(load))
  },
  beforePicture() {
    const curtain = globalThis.__REFRACTO_CURTAIN__
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== curtain)
  },
  whenChanged() {
    const curtain = globalThis.__REFRACTO_CURTAIN__

    if (curtain) {
      document.adoptedStyleSheets.push(curtain)
    }
  }
}
