import { Body1, Button, mergeClasses, Popover, PopoverSurface } from "@fluentui/react-components"
import { useCallbackRef } from "@mantine/hooks"
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { flushSync } from "react-dom"
import type { Change, Conversation, Picture, RunDetails } from "../../../../review/model.ts"
import { MOST_PICTURES } from "../../../../review/source.ts"
import { useNotify } from "../../hooks/useNotify.tsx"
import type { SendStatus } from "../../hooks/useSend.ts"
import { followMentions } from "../MentionText/MentionText.utils.ts"
import { useCommentBoxStyles } from "./CommentBox.styles.ts"
import { completeMention, insertText, type Candidate, type MentionQuery } from "./CommentBox.utils.ts"
import { addGuest, isEmptyComment, type CommentDraft } from "./commentDraft.ts"
import { BoxExtras } from "./components/BoxExtras.tsx"
import { BoxField } from "./components/BoxField.tsx"
import { BoxTools } from "./components/BoxTools.tsx"
import { MentionMenu } from "./components/MentionMenu.tsx"
import { MentionNotice } from "./components/MentionNotice.tsx"
import { SendButton } from "./components/SendButton.tsx"
import { readPictures } from "./readPictures.ts"
import { useInviteGuests } from "./useInviteGuests.ts"
import { useMentionMenu } from "./useMentionMenu.ts"

/**
 * `write` sends something new, `edit` saves something old, and `note` has no button of its own, because the dialog around
 * it has one. That dialog also sends the invites, with `useInviteGuests`.
 */
export type CommentBoxKind = "edit" | "note" | "write"

export interface CommentBoxProps {
  label: string
  placeholder?: string
  draft: CommentDraft
  run: RunDetails
  /** What it answers, whose people come first in the list. */
  conversation?: Conversation
  change?: Change
  kind?: CommentBoxKind
  /** How many lines it has room for. */
  rows?: number
  hasFocus?: boolean
  /** Starts as one line, and opens when someone uses it. */
  isCalm?: boolean
  canBlock?: boolean
  /** Words aren't needed, because the comment has a picture that stays. */
  canBeEmpty?: boolean
  isInvalid?: boolean
  status?: SendStatus | null
  onChange: (draft: CommentDraft) => void
  /** Resolves to whether it worked. */
  onSend?: () => Promise<boolean>
  onLeave?: () => void
}

/** The one place where people write: a comment, an answer, a correction, and the note with a review. */
export function CommentBox(props: CommentBoxProps) {
  const { label, placeholder, draft, run, conversation, change, kind = "write", rows = 2, status = null } = props
  const { hasFocus = false, isCalm = false, canBlock = false, canBeEmpty = false, isInvalid = false } = props
  const { onChange, onSend, onLeave } = props
  const classes = useCommentBoxStyles()
  const menuId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const notify = useNotify()
  const inviteGuests = useInviteGuests()
  const [box, setBox] = useState<HTMLElement | null>(null)
  const [isUsed, setIsUsed] = useState(false)
  const [isReading, setIsReading] = useState(false)
  const menu = useMentionMenu({ run, conversation, change }, handlePick)
  const isEmpty = isEmptyComment(draft)
  const isOpen = !isCalm || isUsed || !isEmpty
  const isSending = status === "sending"
  const canSend = (canBeEmpty || !isEmpty) && !isSending && !isReading
  // Reading takes a moment, and people keep writing. This adds to what the box holds by then.
  const addPictures = useCallbackRef((pictures: readonly Picture[]) =>
    onChange({ ...draft, pictures: [...draft.pictures, ...pictures] })
  )

  /** Makes a change to the text, and puts the caret where people go on typing. */
  function changeText(change: () => void, caret: number) {
    // The caret has to move right away. Letters that someone types before it does would end up in the wrong place.
    flushSync(change)
    field.current?.focus()
    field.current?.setSelectionRange(caret, caret)
  }

  function handlePick(query: MentionQuery, { id, name, memberCount, person }: Candidate) {
    const { text, caret } = completeMention(draft.text, query, name)
    const picked = { start: query.start, mention: { id, name, memberCount } }
    const mentions = followMentions(draft, { text, caret }, picked)
    const guests = person && !person.canOpenProject ? addGuest(draft.guests, person) : draft.guests
    changeText(() => onChange({ ...draft, text, mentions, guests }), caret)
  }

  function handleText(text: string, caret: number) {
    const mentions = followMentions(draft, { text, caret })
    onChange({ ...draft, text, mentions })
    menu.follow(text, caret, mentions)
  }

  function handleInsert(added: string) {
    const { text, caret } = insertText(draft.text, field.current?.selectionStart ?? draft.text.length, added)
    changeText(() => {
      setIsUsed(true)
      handleText(text, caret)
    }, caret)
  }

  async function handleFiles(files: readonly File[]) {
    const room = MOST_PICTURES - draft.pictures.length
    setIsReading(true)
    addPictures(await readPictures(files.slice(0, room)))
    setIsReading(false)

    if (files.length > room) {
      notify({
        title: `Only ${MOST_PICTURES} pictures fit in a comment`,
        body: "The others weren’t added.",
        intent: "warning"
      })
    }
  }

  async function handleSend() {
    if (!canSend || !(await onSend?.())) {
      return
    }

    setIsUsed(false)
    inviteGuests(draft)
  }

  function handleLeave() {
    if (isCalm && isEmpty) {
      setIsUsed(false)
      field.current?.blur()
    }

    onLeave?.()
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (menu.isOpen && menu.handleKey(event)) {
      event.preventDefault()
      event.stopPropagation()
    } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && kind !== "note") {
      event.preventDefault()
      void handleSend()
    } else if (event.key === "Escape" && (onLeave || isCalm)) {
      event.stopPropagation()
      handleLeave()
    }
  }

  const sendButton = <SendButton isOpen={isOpen} isSending={isSending} isDisabled={!canSend} onSend={handleSend} />

  return (
    // A press in here must not start a drag on the picture below.
    <div className={classes.root} onPointerDown={(event: PointerEvent) => event.stopPropagation()}>
      <div
        ref={setBox}
        data-custom="comment box"
        className={mergeClasses(classes.box, (isInvalid || status === "failed") && classes.invalid)}
      >
        <div className={classes.line}>
          <BoxField
            ref={field}
            label={label}
            placeholder={placeholder}
            draft={draft}
            rows={rows}
            isOpen={isOpen}
            isDisabled={isSending}
            isInvalid={isInvalid}
            hasFocus={hasFocus}
            menuId={menu.isOpen && menu.active ? menuId : undefined}
            activeId={menu.isOpen && menu.active ? `${menuId}-${menu.active.id}` : undefined}
            onFocus={() => setIsUsed(true)}
            onKeyDown={handleKeyDown}
            onChange={handleText}
          />
          {!isOpen && <span className={classes.closedSend}>{sendButton}</span>}
        </div>
        {isOpen && (
          <>
            <BoxExtras draft={draft} onChange={onChange} />
            <BoxTools
              draft={draft}
              canAddPictures={kind === "write"}
              canBlock={canBlock}
              isReading={isReading}
              onInsert={handleInsert}
              onFiles={(files) => void handleFiles(files)}
              onChange={onChange}
            >
              {kind === "write" && sendButton}
              {kind === "edit" && (
                <>
                  <Button size="small" appearance="subtle" onClick={onLeave}>
                    Cancel
                  </Button>
                  <Button size="small" appearance="primary" disabledFocusable={!canSend} onClick={handleSend}>
                    Save
                  </Button>
                </>
              )}
            </BoxTools>
          </>
        )}
      </div>
      <MentionNotice draft={draft} isSending={isSending} onChange={onChange} />
      {status === "failed" && (
        <span role="alert" className={classes.problem}>
          <Body1 className={classes.problemText}>
            {kind === "edit" ? "Not saved" : "Not sent"}. Your words are still here.
          </Body1>
          <Button size="small" onClick={handleSend}>
            Try again
          </Button>
        </span>
      )}
      <Popover
        unstable_disableAutoFocus
        open={menu.isOpen}
        positioning={{
          target: box,
          position: "below",
          align: "start",
          offset: 4,
          fallbackPositions: ["after-top", "above-start", "above"]
        }}
        onOpenChange={(_, { open }) => {
          if (!open) {
            menu.close()
          }
        }}
      >
        <PopoverSurface aria-label="Mention someone" className={classes.menu}>
          <MentionMenu id={menuId} menu={menu} />
        </PopoverSurface>
      </Popover>
    </div>
  )
}
