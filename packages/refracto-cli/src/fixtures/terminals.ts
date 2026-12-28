import type { Terminal } from "../terminal/terminal.ts"

/** A terminal of today, with everything that a screen can use. */
export const fullTerminal: Terminal = {
  isInteractive: true,
  columns: 100,
  rows: 40,
  colors: "full",
  hasSymbols: true,
  background: "dark",
  pictures: "sixel",
  // As large as a character of the terminal that stories use.
  character: { width: 12, height: 23 }
}

/** The other terminals that each screen has a drawing for. */
export const otherTerminals = {
  blocks: { ...fullTerminal, pictures: "blocks" },
  light: { ...fullTerminal, background: "light" },
  basicColors: { ...fullTerminal, colors: "basic", pictures: null },
  noColor: { ...fullTerminal, colors: "none", pictures: null },
  onlyLetters: { ...fullTerminal, colors: "none", hasSymbols: false, pictures: null },
  normal: { ...fullTerminal, columns: 80, rows: 24 },
  narrow: { ...fullTerminal, columns: 44 },
  smallest: { ...fullTerminal, columns: 40, rows: 12 }
} satisfies Record<string, Terminal>
