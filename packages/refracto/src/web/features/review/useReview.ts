import { mapValues, omit, pick } from "es-toolkit"
import type {
  Change,
  Conversation,
  Issue,
  Mention,
  ReviewSubmission,
  RunDetails,
  Verdict
} from "../../../review/model.ts"
import { useGetConversationsQuery, useSetFlakyMutation } from "../../shared/api/reviewApi.ts"
import type { CommentDraft, Guest } from "../../shared/components/CommentBox/commentDraft.ts"
import { isHoldingUp } from "../../shared/components/Conversation/Conversation.utils.ts"
import { keepMentioned } from "../../shared/components/MentionText/MentionText.utils.ts"
import { useAttempt } from "../../shared/hooks/useAttempt.ts"
import { useMyAnswer } from "../../shared/hooks/useMyAnswer.ts"
import { EMPTY_DRAFT, useDrafts } from "../../shared/state/drafts.ts"
import {
  canReject,
  findBlock,
  groupOf,
  isSetAside,
  isWaiting,
  newIssuesOf,
  verdictOf,
  type Block,
  type ReviewGroupId
} from "../../shared/state/review.ts"

export interface ReviewGroup {
  id: ReviewGroupId
  label: string
  changes: readonly Change[]
}

/** The same order in the overview, the list, and the keyboard. */
const GROUPS: readonly { id: ReviewGroupId; label: string }[] = [
  { id: "attention", label: "Needs attention" },
  { id: "change", label: "Changes" },
  { id: "flaky", label: "Flaky, set aside" },
  { id: "known", label: "Already failing on main" },
  { id: "done", label: "Reviewed" }
]

const COMMENT_BLOCK: Block = {
  reason: "A comment has to be resolved first",
  label: "Blocked by a comment",
  tab: "comments"
}

const NO_CONVERSATIONS: readonly Conversation[] = []
const NO_MENTIONS: readonly Mention[] = []
const NO_GUESTS: readonly Guest[] = []

export type Review = ReturnType<typeof useReview>

/** What is left, what is blocked, and everything a reviewer can do about it. Nothing is final until they submit. */
export function useReview(run: RunDetails) {
  const saved = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const update = useDrafts((store) => store.update)
  const attempt = useAttempt()
  const [setFlaky] = useSetFlakyMutation()
  const { data: conversations = NO_CONVERSATIONS } = useGetConversationsQuery(run.id)
  const holding = conversations.filter(isHoldingUp)
  const myAnswer = useMyAnswer(run)
  const isLive = run.outcome === "review" && !myAnswer
  const draft = isLive ? saved : EMPTY_DRAFT
  const { note, mentions = NO_MENTIONS, guests = NO_GUESTS } = draft

  function isHeldUp({ id }: Change) {
    return holding.some(({ place }) => place?.changeId === id)
  }

  function findGroup(change: Change): ReviewGroupId {
    const group = groupOf(change, draft)

    return group === "change" && isHeldUp(change) ? "attention" : group
  }

  function findAnyBlock(change: Change): Block | null {
    return findBlock(change, draft) ?? (isHeldUp(change) ? COMMENT_BLOCK : null)
  }

  const groups: ReviewGroup[] = GROUPS.map((group) => ({
    ...group,
    changes: run.changes.filter((change) => findGroup(change) === group.id)
  })).filter(({ changes }) => changes.length > 0)
  const open = run.changes.filter((change) => isWaiting(change, draft))

  /** Saves a decision on this device. Returns a function that takes it back. */
  function decide(changes: readonly Change[], verdict: Verdict | null) {
    const ids = changes.map(({ id }) => id)
    const before = pick({ ...draft.verdicts }, ids)
    const decisions = Object.fromEntries(
      changes.map((change) => [
        change.id,
        {
          verdict,
          saved: change.verdict,
          size: change.size,
          isOptional: isOptional(change)
        }
      ])
    )
    update(run.id, (current) => ({ ...current, verdicts: { ...current.verdicts, ...decisions } }))

    return () =>
      update(run.id, (current) => ({
        ...current,
        verdicts: { ...omit({ ...current.verdicts }, ids), ...before }
      }))
  }

  async function markFlaky(changes: readonly Change[], isFlaky: boolean) {
    const isSaved = await attempt(() =>
      setFlaky({ runId: run.id, storyIds: changes.map(({ id }) => id), isFlaky }).unwrap()
    )

    if (isSaved) {
      // The run stops or starts waiting for these stories, so decisions that were already made count differently.
      update(run.id, (current) => ({
        ...current,
        verdicts: mapValues({ ...current.verdicts }, (decision, id) => {
          const change = changes.find((other) => other.id === id)
          const flaky = isFlaky ? { evidence: null } : null

          return change ? { ...decision, isOptional: isOptional({ ...change, flaky }) } : decision
        })
      }))
    }

    return isSaved
  }

  return {
    /** Whether this person can still decide. */
    isLive,
    /** What this person submitted, or null before they did. */
    myAnswer,
    groups,
    /** Every change in the order people review them. */
    ordered: groups.flatMap(({ changes }) => changes),
    open,
    ready: open.filter((change) => !findAnyBlock(change)),
    /** The conversations that someone has to resolve before anyone can approve the run. */
    holding,
    conversationsOf: ({ id }: Change) => conversations.filter(({ place }) => place?.changeId === id),
    note,
    mentions,
    guests,
    verdictOf: (change: Change) => verdictOf(change, draft),
    isSetAside: (change: Change) => isSetAside(change, draft),
    isWaiting: (change: Change) => isWaiting(change, draft),
    newIssuesOf: (change: Change) => newIssuesOf(change, draft),
    findBlock: findAnyBlock,
    canReject: (change: Change) => canReject(change, draft),
    decide,
    setNote: ({ text, ...people }: Pick<CommentDraft, "guests" | "mentions" | "text">) =>
      update(run.id, (current) => ({ ...current, note: text, ...people })),
    acceptIssue: (change: Change, issue: Issue, reason: string) =>
      update(run.id, (current) => ({
        ...current,
        acceptedIssues: {
          ...current.acceptedIssues,
          [change.id]: { ...current.acceptedIssues[change.id], [issue.id]: reason }
        }
      })),
    markFlaky,
    toSubmission: (): ReviewSubmission => ({
      verdicts: Object.fromEntries(
        run.changes.flatMap((change) => {
          const verdict = verdictOf(change, draft)

          return verdict ? [[change.id, verdict]] : []
        })
      ),
      acceptedIssues: draft.acceptedIssues,
      note: note.trim(),
      mentions: keepMentioned(note, mentions)
    })
  }
}

/** Whether the run doesn't wait for a decision about this change, so that one only counts once it is made. */
function isOptional(change: Change): boolean {
  return isSetAside({ ...change, verdict: null }, EMPTY_DRAFT)
}
