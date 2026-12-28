import { drawAsking } from "./screens/drawRuns.ts"
import { createLiveLines } from "./terminal/createLiveLines.ts"
import type { Terminal } from "./terminal/terminal.ts"

const FRAME_MS = 100

/** A quick answer needs no word about it, and a line that comes and goes at once only flickers. */
const PATIENCE_MS = 300

/** Shows what a command waits for, when that takes a moment. A file or another program doesn't get it. */
export async function whileAsking<Answer>(
  what: string,
  terminal: Terminal,
  output: NodeJS.WriteStream,
  work: Promise<Answer>
): Promise<Answer> {
  if (!terminal.isInteractive) {
    return work
  }

  const live = createLiveLines(output, terminal)
  const start = Date.now()

  const frames = setInterval(() => {
    const waited = Date.now() - start

    if (waited >= PATIENCE_MS) {
      live.update(drawAsking(what, Math.floor(waited / FRAME_MS), terminal))
    }
  }, FRAME_MS)

  try {
    return await work
  } finally {
    clearInterval(frames)
    live.clear()
  }
}
