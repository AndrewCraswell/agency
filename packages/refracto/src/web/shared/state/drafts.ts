import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { Mention, Verdict } from "../../../review/model.ts"
import type { Guest } from "../components/CommentBox/commentDraft.ts"

export interface DraftVerdict {
  /** Null when the person took back a decision that was already saved. */
  verdict: Verdict | null
  /** What the run had saved for it, so that lists can count it without loading the whole run. */
  saved: Verdict | null
  size: number
  /** Set when the run doesn't wait for this decision, because the story is flaky. */
  isOptional?: boolean
}

export interface Draft {
  verdicts: Readonly<Record<string, DraftVerdict>>
  /** Why each new issue was accepted, by change ID and then issue ID. */
  acceptedIssues: Readonly<Record<string, Readonly<Record<string, string>>>>
  note: string
  /** Everyone who was picked for the note, even if their name is gone from it by now. */
  mentions?: readonly Mention[]
  /** Those of them who can't open the project yet. */
  guests?: readonly Guest[]
}

export const EMPTY_DRAFT: Draft = { verdicts: {}, acceptedIssues: {}, note: "" }

interface DraftStore {
  drafts: Readonly<Record<string, Draft>>
  update: (runId: string, change: (draft: Draft) => Draft) => void
  discard: (runId: string) => void
}

/** Reviews that aren't submitted yet. They stay on this device, so closing the page loses nothing. */
export const useDrafts = create<DraftStore>()(
  persist(
    (set) => ({
      drafts: {},
      update: (runId, change) =>
        set(({ drafts }) => ({ drafts: { ...drafts, [runId]: change(drafts[runId] ?? EMPTY_DRAFT) } })),
      discard: (runId) =>
        set(({ drafts }) => ({ drafts: Object.fromEntries(Object.entries(drafts).filter(([id]) => id !== runId)) }))
    }),
    { name: "refracto-drafts", partialize: ({ drafts }) => ({ drafts }) }
  )
)
