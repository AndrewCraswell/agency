import { Link, Subtitle2 } from "@fluentui/react-components"
import type { SearchResults } from "../../../../review/model.ts"
import { Quiet } from "../../../shared/components/Quiet/Quiet.tsx"
import { KIND_LOOKS } from "../kindLooks.tsx"
import { useSearchMessageStyles } from "./SearchMessage.styles.ts"

export interface SearchMessageProps {
  found: SearchResults
  /** Puts the corrected text into the box. */
  onCorrect: (text: string) => void
}

/** Says that nothing matches, and what the results below are instead. */
export function SearchMessage({ found, onCorrect }: SearchMessageProps) {
  const classes = useSearchMessageStyles()
  const { query, correctedText, isElsewhere } = found

  return (
    <output className={classes.message}>
      <Subtitle2>{describeNothing(query)}</Subtitle2>
      {correctedText && (
        <Quiet>
          Showing results for{" "}
          <Link inline onClick={() => onCorrect(correctedText)}>
            {correctedText}
          </Link>
        </Quiet>
      )}
      {isElsewhere && !correctedText && <Quiet>Found elsewhere</Quiet>}
    </output>
  )
}

function describeNothing({ text, kind }: SearchResults["query"]): string {
  const name = kind && KIND_LOOKS[kind].label.toLowerCase()

  if (text === "") {
    return `No ${name ?? "results"} yet`
  }

  return name ? `No ${name} match “${text}”` : `Nothing matches “${text}”`
}
