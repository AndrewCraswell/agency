import { Body1, Button, Tooltip } from "@fluentui/react-components"
import { KeyboardTab20Regular, Ruler20Regular, Speaker220Regular, TextUnderline20Regular } from "@fluentui/react-icons"
import type { ReactElement } from "react"
import type { OpenIssue, Problem, ProblemKind } from "../../../../review/model.ts"
import { useIssueNoteStyles } from "./IssueNote.styles.ts"
import { readAloud } from "./readAloud.ts"

export interface IssueNoteProps {
  problem: Problem
  issue: OpenIssue
  isFixed?: boolean
  /** Let people play what a screen reader says. */
  canPlay?: boolean
}

const ICONS: Partial<Record<ProblemKind, ReactElement>> = {
  keys: <KeyboardTab20Regular />,
  link: <TextUnderline20Regular />,
  size: <Ruler20Regular />,
  speech: <Speaker220Regular />
}

/** What people get, pinned to the part of the picture it is about. */
export function IssueNote({ problem, issue, isFixed = false, canPlay = false }: IssueNoteProps) {
  const classes = useIssueNoteStyles()
  const { kind, colors } = problem
  const text = isFixed ? issue.fix?.result : issue.result
  const color = isFixed ? colors?.fixed.color : colors?.now.color

  // Numbers on the picture already show the order and the levels.
  if (!text || kind === "order" || kind === "heading") {
    return null
  }

  if (kind === "speech" && canPlay) {
    return (
      <Tooltip relationship="description" content="Play it out loud">
        <Button
          icon={ICONS.speech}
          className={classes.speech}
          onPointerDown={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={() => readAloud(text)}
        >
          “{text}”
        </Button>
      </Tooltip>
    )
  }

  return (
    <span data-custom="issue note" className={classes.note}>
      <span aria-hidden className={classes.icon}>
        {kind === "contrast" && color ? <span className={classes.swatch} style={{ background: color }} /> : ICONS[kind]}
      </span>
      <Body1 className={classes.text}>{kind === "speech" ? `“${text}”` : text}</Body1>
    </span>
  )
}
