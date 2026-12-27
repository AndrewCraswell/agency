import { mergeClasses, Option } from "@fluentui/react-components"
import type { SearchResult } from "../../../../review/model.ts"
import { useResultOptionStyles } from "./ResultOption.styles.ts"
import { nameResult } from "./results/nameResult.ts"
import { ResultRow } from "./results/ResultRow.tsx"

export interface ResultOptionProps {
  id: string
  result: SearchResult
  /** What someone typed, which stands out in the result. */
  text: string
  /** Every other result is of the same kind, so that none of them has to say it. */
  isOneKind: boolean
  isActive: boolean
  onOpen: () => void
}

export function ResultOption({ id, result, text, isOneKind, isActive, onOpen }: ResultOptionProps) {
  const classes = useResultOptionStyles()

  return (
    <Option
      id={id}
      value={id}
      text={nameResult(result)}
      checkIcon={null}
      aria-selected={isActive}
      className={mergeClasses(classes.option, isActive && classes.active)}
      onClick={onOpen}
    >
      <ResultRow result={result} text={text} isOneKind={isOneKind} />
    </Option>
  )
}
