import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { RowDecision, Mention, RunSummary } from "../../../review/model.ts"
import { NO_DECISIONS, type Decisions } from "../../../review/verdicts.ts"
import type { Guest } from "../components/CommentBox/commentDraft.ts"
import { projectAddress } from "../projectAddress.ts"

export interface Draft extends Decisions {
  /** A bulk decision is tied to the version the reviewer actually saw. */
  approvedVersion?: string | undefined
  edited?: Readonly<
    Record<
      string,
      {
        before: RunSummary["counts"]
        after: RunSummary["counts"]
        readyBefore: number
        /** Modes approved by ignoring their last issue, for submission after the story leaves the page. */
        issueApprovals?: readonly string[]
        row: RowDecision
        size: number
      }
    >
  >
  note: string
  /** Everyone who was picked for the note, even if their name is gone from it by now. */
  mentions?: readonly Mention[]
  /** Those of them who can't open the project yet. */
  guests?: readonly Guest[]
  /** The run's counts with these decisions, so that lists don't have to load the whole run. */
  counts?: RunSummary["counts"]
}

export const EMPTY_DRAFT: Draft = { ...NO_DECISIONS, note: "" }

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
    {
      // Runs of two projects can have the same ID, and approvals for one must not end up in the other.
      name: `refracto-drafts${projectAddress}`,
      partialize: ({ drafts }) => ({ drafts }),
      version: 1,
      // Drops drafts from before the last change to their shape.
      migrate: () => ({ drafts: {} })
    }
  )
)
