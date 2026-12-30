import { Body1Strong } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { MatchedText } from "./MatchedText.tsx"
import { useResultLayoutStyles } from "./ResultLayout.styles.ts"

export interface ResultLayoutProps {
  picture: ReactNode
  name: string
  text: string
  /** Everything on the second line. */
  facts: ReactNode
  /** A badge or people. */
  end?: ReactNode
}

/** Every kind of result looks the same, so that people can compare them. */
export function ResultLayout({ picture, name, text, facts, end }: ResultLayoutProps) {
  const classes = useResultLayoutStyles()

  return (
    <span className={classes.row}>
      <span className={classes.picture}>{picture}</span>
      <span className={classes.words}>
        <Body1Strong block className={classes.name}>
          <MatchedText value={name} text={text} />
        </Body1Strong>
        <span className={classes.facts}>{facts}</span>
      </span>
      {end}
    </span>
  )
}
