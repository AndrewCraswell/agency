import { createInterface } from "node:readline"
import { findTextStream, print } from "../output.ts"

/** Use line editing for URLs so a paste keeps repeated letters and capitals. */
export async function askAddress(label: string, accepts: (value: string) => boolean, hint: string) {
  const input = process.stdin
  const lines = createInterface({ input, output: findTextStream(), prompt: label + " (leave blank to cancel) " })
  const cancel = () => lines.close()

  const onKey = (_text: string, key: { name?: string }) => {
    if (key.name === "escape") {
      cancel()
    }
  }

  input.on("keypress", onKey)
  lines.on("SIGINT", cancel)

  try {
    lines.prompt()

    for await (const line of lines) {
      const value = line.trim()

      if (!value || accepts(value)) {
        return value || null
      }

      print(hint)
      lines.prompt()
    }

    return null
  } finally {
    input.off("keypress", onKey)
    lines.close()
  }
}
