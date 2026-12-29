import { findTextStream } from "../output.ts"
import { createLiveLines } from "./createLiveLines.ts"
import { openKeyboard } from "./keyboard.ts"
import { readSize } from "./readTerminal.ts"
import type { Terminal } from "./terminal.ts"

/** Shows something until a key answers it. For a key that returns null, it goes on. */
export async function askForKey<Answer>(
  terminal: Terminal,
  draw: (terminal: Terminal) => string[],
  press: (key: string) => Answer | null
): Promise<Answer> {
  const keyboard = openKeyboard(process.stdin)
  const live = openLines(terminal)
  const redraw = () => live.update(draw)
  findTextStream().on("resize", redraw)

  try {
    redraw()
    // Someone could have typed before they saw the question.
    keyboard.startOver()

    for (;;) {
      const answer = press(await keyboard.read())

      if (answer !== null) {
        return answer
      }

      redraw()
    }
  } finally {
    findTextStream().off("resize", redraw)
    keyboard.close()
    live.clear()
  }
}

/** Draws a view in the place of the one before, also when the window gets another size. */
export function openLines(terminal: Terminal) {
  const output = findTextStream()
  let size = sized(terminal)
  const lines = createLiveLines({ write: (text) => output.write(text) }, size)

  const update = (draw: (terminal: Terminal) => string[]) => {
    const now = sized(terminal)

    if (now.columns !== size.columns || now.rows !== size.rows) {
      size = now
      lines.resize(size)
    }

    lines.update(draw(size))
  }

  return {
    update,
    clear: lines.clear
  }
}

/** The terminal as large as its window is now. */
export const sized = (terminal: Terminal): Terminal => ({ ...terminal, ...readSize(findTextStream()) })
