import { Input, mergeClasses } from "@fluentui/react-components"
import { useRef, type KeyboardEvent } from "react"
import { CODE_LENGTH, enterDigits, readTyped, removeDigit, type CodeEdit } from "../code.ts"
import { useCodeInputStyles } from "./CodeInput.styles.ts"

export interface CodeInputProps {
  code: string
  /** The server didn't take this code. The next digit starts a new one. */
  isWrong: boolean
  isDisabled: boolean
  /** The boxes keep the focus while the server checks the code, so that typing goes on after a wrong one. */
  isReadOnly: boolean
  describedBy?: string
  onChange: (code: string) => void
}

const BOXES = Array.from({ length: CODE_LENGTH }, (_, index) => index)

/** One box for each digit. A code from the clipboard, or one that the phone offers, fills them all. */
export function CodeInput({ code, isWrong, isDisabled, isReadOnly, describedBy, onChange }: CodeInputProps) {
  const classes = useCodeInputStyles()
  const boxes = useRef<(HTMLInputElement | null)[]>([])

  function apply(edit: CodeEdit) {
    onChange(edit.code)
    boxes.current[edit.next]?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === "Backspace") {
      event.preventDefault()

      if (!isReadOnly) {
        apply(removeDigit(code, index))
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
    <fieldset className={classes.boxes} aria-label="Code">
      {BOXES.map((index) => (
        <Input
          key={index}
          ref={(box) => {
            boxes.current[index] = box
          }}
          size="large"
          className={mergeClasses(classes.box, index === CODE_LENGTH / 2 && classes.second)}
          input={{ className: classes.digit }}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- Someone just asked for this code, and only it is missing.
          autoFocus={index === 0}
          aria-label={`Digit ${index + 1} of ${CODE_LENGTH}`}
          aria-invalid={isWrong}
          aria-describedby={describedBy}
          disabled={isDisabled}
          readOnly={isReadOnly}
          value={code[index] ?? ""}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => handleKeyDown(event, index)}
          onChange={(_, { value }) =>
            apply(enterDigits(isWrong ? "" : code, index, readTyped(value, code[index] ?? "")))
          }
        />
      ))}
    </fieldset>
  )
}
