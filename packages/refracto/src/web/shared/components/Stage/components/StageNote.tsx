import type { ReactNode, Ref } from "react"
import { useStageNoteStyles } from "./StageNote.styles.ts"

export interface StageNoteProps {
  label: string
  top: number
  mostHeight: number
  /** For measuring what is in it, also when it is longer than what fits. */
  contentRef: Ref<HTMLDivElement>
  isLong: boolean
  children: ReactNode
}

/** Something to read below a picture. A long one scrolls, so that it never covers the bar. */
export function StageNote({ label, top, mostHeight, contentRef, isLong, children }: StageNoteProps) {
  const classes = useStageNoteStyles()

  return (
    <section
      aria-label={label}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Otherwise the keyboard can't scroll it.
      tabIndex={isLong ? 0 : undefined}
      className={classes.note}
      style={{ top, maxHeight: mostHeight }}
    >
      <div ref={contentRef}>{children}</div>
    </section>
  )
}
