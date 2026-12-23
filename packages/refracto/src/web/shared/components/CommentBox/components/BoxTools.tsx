import { Button, Spinner, ToggleButton } from "@fluentui/react-components"
import { Emoji20Regular, ImageAdd20Regular, LockClosed20Regular, Mention20Regular } from "@fluentui/react-icons"
import { useRef, type ReactNode } from "react"
import { MOST_PICTURES } from "../../../../../review/source.ts"
import { EmojiMenu } from "../../EmojiPicker/EmojiMenu.tsx"
import { Hint } from "../../Hint/Hint.tsx"
import type { CommentDraft } from "../commentDraft.ts"
import { useBoxToolsStyles } from "./BoxTools.styles.ts"

export interface BoxToolsProps {
  draft: CommentDraft
  canAddPictures: boolean
  canBlock: boolean
  /** The pictures that someone picked aren't in the draft yet. */
  isReading: boolean
  /** The buttons at the end, which send or save. */
  children: ReactNode
  /** Puts text where the caret is. */
  onInsert: (text: string) => void
  /** Adds the pictures that someone picked. */
  onFiles: (files: readonly File[]) => void
  onChange: (draft: CommentDraft) => void
}

export function BoxTools(props: BoxToolsProps) {
  const { draft, canAddPictures, canBlock, isReading, children, onInsert, onFiles, onChange } = props
  const classes = useBoxToolsStyles()
  const files = useRef<HTMLInputElement>(null)
  const isFull = draft.pictures.length >= MOST_PICTURES

  function handleFiles(input: HTMLInputElement) {
    onFiles([...(input.files ?? [])])
    // Otherwise the browser wouldn't tell anyone when the same file is picked again.
    input.value = ""
  }

  return (
    <div className={classes.root}>
      <Hint label="Mention someone (@)">
        <Button
          size="small"
          appearance="subtle"
          icon={<Mention20Regular />}
          className={classes.tool}
          onClick={() => onInsert("@")}
        />
      </Hint>
      <EmojiMenu label="Add an emoji" onPick={onInsert}>
        <Button size="small" appearance="subtle" icon={<Emoji20Regular />} className={classes.tool} />
      </EmojiMenu>
      {canAddPictures && (
        <>
          <Hint label={isFull ? "No room for more pictures" : "Add a picture"}>
            <Button
              size="small"
              appearance="subtle"
              icon={isReading ? <Spinner size="extra-tiny" aria-hidden /> : <ImageAdd20Regular />}
              disabledFocusable={isReading || isFull}
              className={classes.tool}
              onClick={() => files.current?.click()}
            />
          </Hint>
          <input
            ref={files}
            hidden
            multiple
            type="file"
            accept="image/*"
            aria-label="Pictures to add"
            onChange={(event) => handleFiles(event.currentTarget)}
          />
        </>
      )}
      {canBlock && (
        <Hint label={draft.isBlocking ? "Blocks approval until it’s resolved" : "Block approval until it’s resolved"}>
          <ToggleButton
            size="small"
            appearance="subtle"
            icon={<LockClosed20Regular />}
            checked={draft.isBlocking}
            className={classes.tool}
            onClick={() => onChange({ ...draft, isBlocking: !draft.isBlocking })}
          />
        </Hint>
      )}
      <span className={classes.end}>{children}</span>
    </div>
  )
}
