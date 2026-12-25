export type Emphasis = "bold" | "italic"

// Plain-text platforms preserve Unicode letters in the editor and preview.
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

const styles = [0, 0x1d434, 0x1d400, 0x1d468].map((start) =>
  Array.from(alphabet, (char, i) => {
    if (!start) {
      return char
    }

    return start === 0x1d434 && char === "h" ? "ℎ" : String.fromCodePoint(start + i)
  })
)

const characters = new Map(
  styles.flatMap((row, style) => row.map((char, letter) => [char, { letter, style }] as const))
)

export function emphasize(text: string, style: Emphasis, article: boolean) {
  const step = style === "bold" ? 2 : 1
  const active = (index: number) => index === 3 || index === step

  if (article) {
    return text
      .split("\n")
      .map((line) => {
        if (!line.trim()) {
          return line
        }

        const marked = line.match(/^(\*{1,3})([^*]+)\1$/)
        const weight = marked?.[1].length ?? 0
        const mark = "*".repeat(active(weight) ? weight - step : weight + step)

        return mark + (marked?.[2] ?? line) + mark
      })
      .join("\n")
  }

  const chars = Array.from(text)

  const add = chars.some((char) => {
    const info = characters.get(char)

    return info && !active(info.style)
  })

  return chars
    .map((char) => {
      const info = characters.get(char)

      if (!info || active(info.style) === add) {
        return char
      }

      const next = info.style + (add ? step : -step)

      return styles[next][info.letter]
    })
    .join("")
}

export function toggleBlock(text: string, marker: string) {
  const lines = text.split("\n")
  const clear = lines.every((line) => !line.trim() || line.startsWith(marker))

  return lines
    .map((line) => {
      if (!text) {
        return marker
      }

      if (!line.trim()) {
        return line
      }

      return clear ? line.slice(marker.length) : marker + line.replace(/^(?:#{2,3}|>|-|\d+\.) /, "")
    })
    .join("\n")
}

export function numberedList(text: string) {
  const lines = text.split("\n")
  const numbered = lines.every((line) => !line.trim() || /^\d+\.\s/.test(line))
  let count = 0

  return lines
    .map((line) => {
      if (!text) {
        return "1. "
      }

      if (!line.trim()) {
        return line
      }

      const phrase = line.replace(/^\d+\.\s/, "")

      return numbered ? phrase : ++count + ". " + phrase
    })
    .join("\n")
}

export function linkedText(text: string, href: string, article: boolean) {
  if (!text.trim()) {
    return href
  }

  if (article) {
    const url = href.replaceAll("(", "%28").replaceAll(")", "%29")

    return "[" + text.replaceAll("]", "") + "](" + url + ")"
  }

  return text + " " + href
}
