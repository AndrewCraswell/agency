import {
  Button,
  Field,
  mergeClasses,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Textarea
} from "@fluentui/react-components"
import { useState } from "react"
import { useCommentPinsStyles } from "./CommentPins.styles.ts"

export interface NewCommentProps {
  place: { left: number; top: number }
  isOpen: boolean
  onClose: () => void
  onAdd: (text: string) => Promise<void>
}

const HALF = 7

export function NewComment({ place, isOpen, onClose, onAdd }: NewCommentProps) {
  const classes = useCommentPinsStyles()
  const [text, setText] = useState("")
  const comment = text.trim()

  async function handleAdd() {
    if (comment) {
      await onAdd(comment)
      setText("")
    }
  }

  return (
    <Popover open={isOpen} withArrow trapFocus positioning="above" onOpenChange={(_, { open }) => !open && onClose()}>
      <PopoverTrigger disableButtonEnhancement>
        <span
          className={mergeClasses(classes.spot, !isOpen && classes.hidden)}
          style={{ left: place.left - HALF, top: place.top - HALF }}
        />
      </PopoverTrigger>
      <PopoverSurface aria-label="New comment" className={classes.form}>
        <Field label="Comment">
          <Textarea value={text} rows={3} onChange={(_, { value }) => setText(value)} />
        </Field>
        <span className={classes.actions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button appearance="primary" disabledFocusable={!comment} onClick={handleAdd}>
            Add
          </Button>
        </span>
      </PopoverSurface>
    </Popover>
  )
}
