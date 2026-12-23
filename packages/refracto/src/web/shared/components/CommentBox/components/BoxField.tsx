import { mergeClasses, Textarea } from "@fluentui/react-components"
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type KeyboardEvent, type Ref } from "react"
import { MentionText } from "../../MentionText/MentionText.tsx"
import type { CommentDraft } from "../commentDraft.ts"
import { useBoxFieldStyles } from "./BoxField.styles.ts"

export interface BoxFieldProps {
  ref: Ref<HTMLTextAreaElement>
  label: string
  placeholder: string | undefined
  draft: CommentDraft
  rows: number
  isOpen: boolean
  isDisabled: boolean
  isInvalid: boolean
  hasFocus: boolean
  /** The list of people, while it is open. */
  menuId: string | undefined
  activeId: string | undefined
  onChange: (text: string, caret: number) => void
  onFocus: () => void
  onKeyDown: (event: KeyboardEvent) => void
}

const LINE_HEIGHT = 20
/** Keeps the height of a line that is still empty. */
const EMPTY_LINE = "\u200B"

/** A text area that grows with its text and shows names in color. */
export function BoxField(props: BoxFieldProps) {
  const { ref, label, placeholder, draft, rows, isOpen, isDisabled, isInvalid, hasFocus, menuId, activeId } = props
  const { onChange, onFocus, onKeyDown } = props
  const classes = useBoxFieldStyles()
  const field = useRef<HTMLTextAreaElement>(null)
  const unreachedIds = draft.guests.filter(({ isInvited }) => !isInvited).map(({ id }) => id)
  useImperativeHandle<HTMLTextAreaElement | null, HTMLTextAreaElement | null>(ref, () => field.current, [])

  const takeFocus = useEffectEvent(() => {
    // Without this, the page would jump to the box, and the picture it is about would move away.
    field.current?.focus({ preventScroll: true })
    field.current?.setSelectionRange(draft.text.length, draft.text.length)
  })

  useEffect(() => {
    if (hasFocus) {
      takeFocus()
    }
  }, [hasFocus])

  return (
    <div className={mergeClasses(classes.root, isOpen && classes.open)}>
      <div aria-hidden className={classes.mirror} style={{ minHeight: (isOpen ? rows : 1) * LINE_HEIGHT }}>
        <MentionText text={draft.text} mentions={draft.mentions} unreachedIds={unreachedIds} />
        {EMPTY_LINE}
      </div>
      <Textarea
        value={draft.text}
        placeholder={placeholder}
        disabled={isDisabled}
        className={classes.field}
        textarea={{
          ref: field,
          className: mergeClasses(classes.text, isOpen && classes.openText),
          "aria-label": label,
          "aria-invalid": isInvalid || undefined,
          "aria-autocomplete": "list",
          "aria-controls": menuId,
          "aria-activedescendant": activeId
        }}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        onChange={(event, { value }) => onChange(value, event.target.selectionStart)}
      />
    </div>
  )
}
