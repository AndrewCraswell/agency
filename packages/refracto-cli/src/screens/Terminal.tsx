import { WebglAddon } from "@xterm/addon-webgl"
import { Terminal as Xterm } from "@xterm/xterm"
import "@xterm/xterm/css/xterm.css"
import { useEffect, useRef } from "react"

const BACKGROUND = "#0D1020"

interface TerminalProps {
  /** What a command prints. */
  text: string
  columns?: number
  rows?: number
}

/** Shows what a command prints, in a real terminal. */
export function Terminal({ text, columns = 100, rows = 24 }: TerminalProps) {
  const place = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!place.current) {
      return
    }

    const terminal = new Xterm({
      cols: columns,
      rows,
      // Commands only print `\n`. Outside a browser, the system also moves to the start of the line.
      convertEol: true,
      disableStdin: true,
      fontFamily: "monospace",
      // A character is 0.6 times as wide as the font is high, so this gives it a whole number of pixels.
      fontSize: 20,
      theme: { background: BACKGROUND, foreground: "#D5DAEC", cursor: BACKGROUND }
    })

    terminal.open(place.current)
    // This draws blocks and lines itself, as most terminals do. The letters of a font leave thin gaps between them. Keeping
    // what it drew lets a screenshot see it.
    terminal.loadAddon(new WebglAddon(true))
    terminal.write(text)

    return () => terminal.dispose()
  }, [text, columns, rows])

  return (
    <div ref={place} style={{ minHeight: "100vh", padding: 24, boxSizing: "border-box", background: BACKGROUND }} />
  )
}
