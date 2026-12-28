/** How to put a picture into a terminal. `blocks` draws it with colored half blocks, which works almost everywhere. */
export type PictureFormat = "kitty" | "sixel" | "blocks"

/** The size of a window in characters. */
export interface WindowSize {
  columns: number
  rows: number
}

/** What a terminal can show. Every screen is drawn from this, so a story can ask for any terminal. */
export interface Terminal extends WindowSize {
  /** Someone looks at it. If not, the output goes to a file, a log, or another program. */
  isInteractive: boolean
  /** `full` is 24 bits, `basic` is the 16 colors that everyone can choose for themselves. */
  colors: "full" | "basic" | "none"
  /** It has blocks, lines, and check marks, and not only the letters of a keyboard. */
  hasSymbols: boolean
  /** The background, or null when the terminal doesn't say. */
  background: "dark" | "light" | null
  /** Null when the terminal has too few colors for one. */
  pictures: PictureFormat | null
  /** The size of a character in pixels. */
  character: { width: number; height: number }
}
