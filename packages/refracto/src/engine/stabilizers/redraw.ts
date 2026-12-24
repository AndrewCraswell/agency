import type { Stabilizer } from "../../contracts/stabilizer.ts"

/**
 * Draws the whole page again. What the browser drew while the page was changing can differ by one step of color in a few
 * pixels, at the ends of lines and text.
 */
export const redraw: Stabilizer = {
  async beforePicture() {
    async function nextFrames() {
      for (let frame = 0; frame < 2; frame += 1) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    }

    // This touches every element and changes nothing visible. It is gone again before the picture.
    const style = new CSSStyleSheet()
    style.replaceSync("* { caret-color: transparent !important }")
    document.adoptedStyleSheets.push(style)
    await nextFrames()
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== style)
    await nextFrames()
  }
}
