import { tokens } from "@fluentui/react-components"
import {
  ArrowReply16Filled,
  Checkmark12Filled,
  CheckmarkCircle12Filled,
  CheckmarkCircle16Filled,
  DismissCircle12Filled,
  DismissCircle16Filled,
  Eye12Filled,
  Mention16Filled,
  Warning12Filled,
  Warning16Filled
} from "@fluentui/react-icons"
import type { ReactElement } from "react"
import type { Notice, Verdict } from "../../../../review/model.ts"

/** What someone said, or that they are holding something up. */
export type AnswerMark = Verdict | "blocking"

/** What someone said, or why they are in a list. */
export type AvatarMark = AnswerMark | Notice["kind"]

/** Looks up what someone said. Large avatars have room for a larger sign. */
export const answerMarks: Record<AnswerMark, { small: ReactElement; large: ReactElement; color: string }> = {
  approved: {
    small: <CheckmarkCircle12Filled />,
    large: <CheckmarkCircle16Filled />,
    color: tokens.colorStatusSuccessForeground1
  },
  rejected: {
    small: <DismissCircle12Filled />,
    large: <DismissCircle16Filled />,
    color: tokens.colorStatusDangerForeground1
  },
  blocking: { small: <Warning12Filled />, large: <Warning16Filled />, color: tokens.colorStatusWarningForeground3 }
}

export const noticeMarks: Record<Notice["kind"], ReactElement> = {
  mention: <Mention16Filled />,
  reply: <ArrowReply16Filled />,
  resolved: <Checkmark12Filled />,
  review: <Eye12Filled />
}
