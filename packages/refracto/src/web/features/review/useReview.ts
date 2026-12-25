import { groupBy, mapValues, omit } from "es-toolkit"
import type {
  Change,
  Conversation,
  Issue,
  Mention,
  ReviewSubmission,
  RunDetails,
  Verdict
} from "../../../review/model.ts"
import {
  countScreenshots,
  isShotWaiting,
  listScreenshots,
  newIssuesIn,
  verdictOfShot,
  type Screenshot
} from "../../../review/verdicts.ts"
import { useGetConversationsQuery, useSetFlakyMutation } from "../../shared/api/reviewApi.ts"
import type { CommentDraft, Guest } from "../../shared/components/CommentBox/commentDraft.ts"
import { isHoldingUp } from "../../shared/components/Conversation/Conversation.utils.ts"
import { keepMentioned } from "../../shared/components/MentionText/MentionText.utils.ts"
import { useAttempt } from "../../shared/hooks/useAttempt.ts"
import { useMyAnswer } from "../../shared/hooks/useMyAnswer.ts"
import { EMPTY_DRAFT, useDrafts, type Draft } from "../../shared/state/drafts.ts"
import {
  canReject,
  findBlock,
  firstShot,
  groupOf,
  isSetAside,
  verdictOf,
  type Block,
  type ReviewGroupId
} from "../../shared/state/review.ts"

export interface ReviewGroup {
  id: ReviewGroupId
  label: string
  changes: readonly Change[]
}

/** The same order in the list and for the keyboard. */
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

/** What a decision leads to. */
export interface Decided {
  undo: () => void
  /** The screenshots that wait for a decision after this one. */
  waiting: readonly Screenshot[]
}

/** What is left, what is blocked, and everything a reviewer can do about it. Nothing is final until they submit. */
export function useReview(run: RunDetails) {
  const saved = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const updateDraft = useDrafts((store) => store.update)
  const attempt = useAttempt()
  const [setFlaky] = useSetFlakyMutation()
  const { data: conversations = NO_CONVERSATIONS } = useGetConversationsQuery(run.id)
  const holding = conversations.filter(isHoldingUp)
  const myAnswer = useMyAnswer(run)
  // A run where only flaky stories changed waits for nobody, but someone can still approve or reject their pictures.
  const isOptional = run.outcome === "unchanged" && run.changes.some(({ flaky }) => flaky !== null)
  const isLive = (run.outcome === "review" || isOptional) && !myAnswer
  const draft = isLive ? saved : EMPTY_DRAFT
  const { note, mentions = NO_MENTIONS, guests = NO_GUESTS } = draft
  const screenshots = listScreenshots(run.changes)
  const open = screenshots.filter((screenshot) => isShotWaiting(screenshot, draft))

  function findAnyBlock(screenshot: Screenshot): Block | null {
    const { change, shot } = screenshot
    const isHeldUp = holding.some(({ place }) => place?.changeId === change.id && place.shotId === shot.id)

    return findBlock(screenshot, draft) ?? (isHeldUp && shot.toDecide !== null ? COMMENT_BLOCK : null)
  }

  /** What holds up a story, which is the first of its open screenshots that something holds up. */
  function findStoryBlock(change: Change): Block | null {
    const waiting = listScreenshots([change]).filter((screenshot) => isShotWaiting(screenshot, draft))

    return waiting.map(findAnyBlock).find((block) => block !== null) ?? null
  }

  function findGroup(change: Change): ReviewGroupId {
    const group = groupOf(change, draft)

    return group === "change" && findStoryBlock(change) ? "attention" : group
  }

  const byGroup: Partial<Record<ReviewGroupId, readonly Change[]>> = groupBy([...run.changes], findGroup)

  const groups: ReviewGroup[] = GROUPS.flatMap((group) => {
    const changes = byGroup[group.id]

    return changes ? [{ ...group, changes }] : []
  })

  /** Changes the draft, and counts again for the lists that show this run without its stories. */
  function update(change: (draft: Draft) => Draft, changes = run.changes) {
    updateDraft(run.id, (current) => {
      const next = change(current)

      return { ...next, counts: countScreenshots(changes, next) }
    })
  }

  /** Saves a change to the decisions on this device. Taking it back leaves everything else that happened since. */
  function change(decide: (draft: Draft) => Draft, restore: (draft: Draft) => Draft): Decided {
    update(decide)
    const next = decide(draft)

    return {
      undo: () => update(restore),
      waiting: screenshots.filter((screenshot) => isShotWaiting(screenshot, next))
    }
  }

  function decide(decided: readonly Screenshot[], verdict: Verdict): Decided {
    const all = decided.flatMap(withExamples)

    return change(
      (current) => setVerdicts(current, all, () => verdict),
      (current) => setVerdicts(current, all, (screenshot) => savedVerdict(draft, screenshot))
    )
  }

  /** Opens screenshots again. Where ignoring the issues was the decision, that goes too. */
  function takeBack(decided: readonly Screenshot[]): Decided {
    const all = decided.flatMap(withExamples)
    const settled = all.filter(({ shot }) => shot.toDecide === "issues")

    return change(
      (current) =>
        settled.reduce(
          (next, { change: story, shot }) =>
            setReasons(next, story, (reasons) =>
              omit(
                reasons,
                story.issues.filter(({ states }) => states[shot.id] === "new").map(({ id }) => id)
              )
            ),
          setVerdicts(current, all, () => null)
        ),
      (current) =>
        settled.reduce(
          (next, { change: story }) => setReasons(next, story, () => ({ ...draft.acceptedIssues[story.id] })),
          setVerdicts(current, all, (screenshot) => savedVerdict(draft, screenshot))
        )
    )
  }

  function ignoreIssue(story: Change, issue: Issue, reason: string): Decided {
    return change(
      (current) => setReasons(current, story, (reasons) => ({ ...reasons, [issue.id]: reason })),
      (current) => setReasons(current, story, (reasons) => omit(reasons, [issue.id]))
    )
  }

  async function markFlaky(stories: readonly Change[], isFlaky: boolean) {
    const storyIds = stories.map(({ id }) => id)
    const isSaved = await attempt(() => setFlaky({ runId: run.id, storyIds, isFlaky }).unwrap())

    if (isSaved) {
      // The run stops or starts waiting for these stories, which changes what there is to count.
      const flaky = isFlaky ? { evidence: null } : null
      update(
        (current) => current,
        run.changes.map((other) => (storyIds.includes(other.id) ? { ...other, flaky } : other))
      )
    }

    return isSaved
  }

  return {
    /** Whether this person can still decide. */
    isLive,
    /** What this person submitted, or null before they did. */
    myAnswer,
    groups,
    /** Every story in the order people review them. */
    ordered: groups.flatMap(({ changes }) => changes),
    /** Every screenshot that waits for a decision. */
    open,
    /** Every screenshot that people can still decide on, also where nobody waits for it because its story is flaky. */
    undecided: screenshots.filter(
      (screenshot) => screenshot.shot.toDecide !== null && verdictOfShot(screenshot, draft) === null
    ),
    /** Those of them that nothing holds up. */
    ready: open.filter((screenshot) => !findAnyBlock(screenshot)),
    counts: countScreenshots(run.changes, draft),
    /** The conversations that someone has to resolve before anyone can approve the run. */
    holding,
    note,
    mentions,
    guests,
    verdictOf: (story: Change) => verdictOf(story, draft),
    verdictOfShot: (screenshot: Screenshot) => verdictOfShot(screenshot, draft),
    isSetAside: (story: Change) => isSetAside(story, draft),
    firstShot: (story: Change) => firstShot(story, draft),
    newIssuesIn: (screenshot: Screenshot) => newIssuesIn(screenshot, draft),
    /** Why an issue is ignored: what this person just said, or else what the run has saved. */
    reasonOf: ({ change: story, shot }: Screenshot, { id, reasons }: Issue) =>
      draft.acceptedIssues[story.id]?.[id] ?? reasons[shot.id] ?? null,
    findBlock: findAnyBlock,
    findStoryBlock,
    canReject,
    decide,
    takeBack,
    ignoreIssue,
    markFlaky,
    setNote: ({ text, ...people }: Pick<CommentDraft, "guests" | "mentions" | "text">) =>
      update((current) => ({ ...current, note: text, ...people })),
    toSubmission: (): ReviewSubmission => ({
      verdicts: Object.fromEntries(
        run.changes.flatMap((story) => {
          const verdicts = story.shots.flatMap((shot) => {
            const verdict = verdictOfShot({ change: story, shot }, draft)

            return verdict ? [[shot.id, verdict] as const] : []
          })

          return verdicts.length > 0 ? [[story.id, Object.fromEntries(verdicts)]] : []
        })
      ),
      acceptedIssues: draft.acceptedIssues,
      note: note.trim(),
      mentions: keepMentioned(note, mentions)
    })
  }
}

/** The examples of a change that many screenshots share all get the same decision. */
function withExamples({ change, shot }: Screenshot): readonly Screenshot[] {
  return change.size === null ? [{ change, shot }] : change.shots.map((example) => ({ change, shot: example }))
}

function savedVerdict({ verdicts }: Draft, { change, shot }: Screenshot): Verdict | null | undefined {
  return verdicts[change.id]?.[shot.id]
}

function setVerdicts(
  draft: Draft,
  screenshots: readonly Screenshot[],
  verdictFor: (screenshot: Screenshot) => Verdict | null | undefined
): Draft {
  const verdicts = mapValues({ ...draft.verdicts }, (byShot) => ({ ...byShot }))

  for (const screenshot of screenshots) {
    const { change, shot } = screenshot
    verdicts[change.id] = { ...verdicts[change.id], [shot.id]: verdictFor(screenshot) }
  }

  return { ...draft, verdicts }
}

function setReasons(
  draft: Draft,
  { id }: Change,
  edit: (reasons: Record<string, string>) => Record<string, string>
): Draft {
  return { ...draft, acceptedIssues: { ...draft.acceptedIssues, [id]: edit({ ...draft.acceptedIssues[id] }) } }
}
