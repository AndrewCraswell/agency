import { escapeRegExp } from "es-toolkit"
import { splitWords } from "../../../../../review/search/rankMatch.ts"
import { useMatchedTextStyles } from "./MatchedText.styles.ts"

export interface MatchedTextProps {
  value: string
  /** What someone typed. */
  text: string
}

/** Text in which every word that someone typed stands out. */
export function MatchedText({ value, text }: MatchedTextProps) {
  const classes = useMatchedTextStyles()
  const words = splitWords(text)

  if (words.length === 0) {
    return value
  }

  // The expression keeps the words that it splits at, so they are every second piece.
  const pieces = value.split(new RegExp(`(${words.map(escapeRegExp).join("|")})`, "gi"))

  return pieces.map((piece, index) =>
    index % 2 === 1 ? (
      <span key={`${index} ${piece}`} className={classes.match}>
        {piece}
      </span>
    ) : (
      piece
    )
  )
}
