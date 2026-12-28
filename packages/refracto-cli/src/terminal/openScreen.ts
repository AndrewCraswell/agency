import type { TextOutput } from "./createLiveLines.ts"

export interface Screen {
  /** Shows a text in the place of the one before. */
  draw(this: void, text: string): void
  /** Brings back what was in the terminal before. */
  close(this: void): void
}

const OWN_SCREEN = { open: "\u001B[?1049h", close: "\u001B[?1049l" }
const CURSOR = { hide: "\u001B[?25l", show: "\u001B[?25h" }

/** The terminal shows what is between these at once, so nothing flickers. */
const FRAME = { start: "\u001B[?2026h", end: "\u001B[?2026l" }

const CLEAR = "\u001B[H\u001B[2J"

/** Kitty keeps its pictures when the text is cleared. */
const CLEAR_KITTY_PICTURES = "\u001B_Ga=d,q=2\u001B\\"

/** Uses the whole window, and leaves the text that was in it alone. */
export function openScreen(output: TextOutput, { hasKittyPictures }: { hasKittyPictures: boolean }): Screen {
  const clear = `${hasKittyPictures ? CLEAR_KITTY_PICTURES : ""}${CLEAR}`
  output.write(`${OWN_SCREEN.open}${CURSOR.hide}`)

  return {
    draw: (text) => void output.write(`${FRAME.start}${clear}${text}${FRAME.end}`),
    close: () => void output.write(`${clear}${CURSOR.show}${OWN_SCREEN.close}`)
  }
}
