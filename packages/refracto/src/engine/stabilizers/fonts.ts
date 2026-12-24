import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** Waits for the fonts that the page uses. */
export const fonts: Stabilizer = {
  async whenFinished() {
    await document.fonts.ready
  }
}
