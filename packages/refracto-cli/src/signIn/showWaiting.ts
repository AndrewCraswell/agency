import { drawSignIn, type SignInView } from "../screens/drawSignIn.ts"
import { createLiveLines } from "../terminal/createLiveLines.ts"
import { readSize } from "../terminal/readTerminal.ts"
import type { Terminal } from "../terminal/terminal.ts"

const FRAME_MS = 100

type WaitingFacts = Pick<SignInView, "code" | "isBrowserOpen" | "link" | "page" | "secondsLeft" | "title">

/** Shows the code and the time that is left, until someone has answered. A file or another program gets it once. */
export function showWaiting(facts: WaitingFacts, firstTerminal: Terminal, output: NodeJS.WriteStream) {
  const start = Date.now()
  let terminal = firstTerminal
  let { isBrowserOpen } = facts

  function draw(): string[] {
    const waited = Date.now() - start

    return drawSignIn(
      {
        ...facts,
        isBrowserOpen,
        lifeSeconds: facts.secondsLeft,
        secondsLeft: Math.max(0, Math.ceil(facts.secondsLeft - waited / 1000)),
        tick: Math.floor(waited / FRAME_MS)
      },
      terminal
    )
  }

  if (!terminal.isInteractive) {
    output.write(`${draw().join("\n")}\n`)

    return { changeBrowser: () => undefined, stop: () => undefined }
  }

  const live = createLiveLines(output, terminal)

  const frames = setInterval(() => {
    const size = readSize(output)

    if (size.columns !== terminal.columns || size.rows !== terminal.rows) {
      terminal = { ...terminal, ...size }
      live.resize(size)
    }

    live.update(draw())
  }, FRAME_MS)

  live.update(draw())
  let isStopped = false

  return {
    /** No browser opened after all, so people need the address. */
    changeBrowser(isOpen: boolean) {
      isBrowserOpen = isOpen
    },
    stop() {
      if (!isStopped) {
        isStopped = true
        clearInterval(frames)
        live.clear()
      }
    }
  }
}
