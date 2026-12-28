import { ImageAddon } from "@xterm/addon-image"
import { WebglAddon } from "@xterm/addon-webgl"
import { Terminal as Xterm } from "@xterm/xterm"
import "@xterm/xterm/css/xterm.css"
import { useEffect, useRef } from "react"
import type { Terminal as TerminalType } from "../terminal/terminal.ts"

/** The 16 colors of Windows Terminal. Each terminal has its own. */
const BASIC_COLORS = {
  black: "#0C0C0C",
  red: "#C50F1F",
  green: "#13A10E",
  yellow: "#C19C00",
  blue: "#0037DA",
  magenta: "#881798",
  cyan: "#3A96DD",
  white: "#CCCCCC",
  brightBlack: "#767676",
  brightRed: "#E74856",
  brightGreen: "#16C60C",
  brightYellow: "#F9F1A5",
  brightBlue: "#3B78FF",
  brightMagenta: "#B4009E",
  brightCyan: "#61D6D6",
  brightWhite: "#F2F2F2"
}

const THEMES = {
  dark: { ...BASIC_COLORS, background: "#0D1020", foreground: "#D5DAEC", cursor: "#0D1020" },
  light: { ...BASIC_COLORS, background: "#FFFFFF", foreground: "#2C3348", cursor: "#FFFFFF" }
}

const ONE_PIXEL = "\u001BP0;1;0q#0;2;0;0;0#0@\u001B\\"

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
    const images = new ImageAddon()
    terminal.loadAddon(images)
    let frame = 0

    // The add-on loads its decoder late, and drops every picture until then.
    const writeOnceReady = () => {
      terminal.write(ONE_PIXEL, () => {
        if (images.storageUsage > 0) {
          terminal.reset()
          terminal.write(text)
        } else {
          frame = requestAnimationFrame(writeOnceReady)
        }
      })
    }

    writeOnceReady()

    return () => {
      cancelAnimationFrame(frame)
      terminal.dispose()
    }
  }, [text, columns, rows, theme])

  return (
    <div
      ref={place}
      style={{ minHeight: "100vh", padding: 24, boxSizing: "border-box", background: theme.background }}
    />
  )
}
