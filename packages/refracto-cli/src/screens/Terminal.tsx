import { ImageAddon } from "@xterm/addon-image"
import { WebglAddon } from "@xterm/addon-webgl"
import { Terminal as Xterm } from "@xterm/xterm"
import "@xterm/xterm/css/xterm.css"
import { useEffect, useRef } from "react"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"

const THEMES = {
  dark: { background: "#0D1020", foreground: "#D5DAEC", cursor: "#0D1020" },
  light: { background: "#FFFFFF", foreground: "#2C3348", cursor: "#FFFFFF" }
}

interface TerminalProps {
  /** What a command prints. */
  text: string
  terminal: Pick<TerminalType, "background" | "columns" | "rows">
}

/** Shows what a command prints, in a real terminal. */
export function Terminal({ text, terminal: { background, columns, rows } }: TerminalProps) {
  const place = useRef<HTMLDivElement>(null)
  const theme = THEMES[background ?? "dark"]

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
      theme
    })

    terminal.open(place.current)
    // This draws blocks and lines itself, as most terminals do. The letters of a font leave thin gaps between them. Keeping
    // what it drew lets a screenshot see it.
    terminal.loadAddon(new WebglAddon(true))
    terminal.loadAddon(new ImageAddon())
    terminal.write(text)

    return () => terminal.dispose()
  }, [text, columns, rows, theme])

  return (
    <div
      ref={place}
      style={{ minHeight: "100vh", padding: 24, boxSizing: "border-box", background: theme.background }}
    />
  )
}
