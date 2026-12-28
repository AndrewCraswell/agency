import { Input } from "@fluentui/react-components"
import { useRef, type KeyboardEvent } from "react"
import { enterText, readTyped, removeFrom, type CodeEdit, type CodeKind } from "../code.ts"
import { useCodeInputStyles } from "./CodeInput.styles.ts"

export interface CodeInputProps {
  kind: CodeKind
  code: string
  /** The server didn't take this code. What someone types next starts a new one. */
  isWrong: boolean
  isDisabled: boolean
  /** The boxes keep the focus while the server checks the code, so that typing goes on after a wrong one. */
  isReadOnly: boolean
  describedBy?: string
  onChange: (code: string) => void
}

/** One box for each digit or letter. A code from the clipboard, or one that the phone offers, fills them all. */
export function CodeInput({ kind, code, isWrong, isDisabled, isReadOnly, describedBy, onChange }: CodeInputProps) {
  const classes = useCodeInputStyles()
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const { length, unit, inputMode } = kind
  const half = length / 2
  const oneHalf = `repeat(${half}, minmax(0, 1fr))`

  function apply(edit: CodeEdit) {
    onChange(edit.code)
    boxes.current[edit.next]?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === "Backspace") {
      event.preventDefault()

      if (!isReadOnly) {
        apply(removeFrom(code, index))
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault()
      boxes.current[index - 1]?.focus()
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      boxes.current[index + 1]?.focus()
    }
  }

  return (
    <fieldset
      className={classes.boxes}
      // The gap in the middle splits the code in two, which is easier to read.
      style={{ gridTemplateColumns: `${oneHalf} 4px ${oneHalf}` }}
      aria-label="Code"
    >
      {Array.from({ length }, (_, index) => (
        <Input
          key={index}
          ref={(box) => {
            boxes.current[index] = box
          }}
          size="large"
          className={classes.box}
          style={index === half ? { gridColumnStart: half + 2 } : undefined}
          input={{ className: classes.sign }}
          inputMode={inputMode}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- Someone just asked for this code, and only it is missing.
          autoFocus={index === 0}
          aria-label={`${unit} ${index + 1} of ${length}`}
          aria-invalid={isWrong}
          aria-describedby={describedBy}
          disabled={isDisabled}
          readOnly={isReadOnly}
          value={code[index] ?? ""}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => handleKeyDown(event, index)}
          onChange={(_, { value }) =>
            apply(enterText(kind, isWrong ? "" : code, index, readTyped(value, code[index] ?? "")))
          }
        />
      ))}
    </fieldset>
  )
}
