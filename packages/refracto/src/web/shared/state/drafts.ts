import { mapValues } from "es-toolkit"
import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { Mention, RunSummary } from "../../../review/model.ts"
import { NO_DECISIONS, type Decisions } from "../../../review/verdicts.ts"
import type { Guest } from "../components/CommentBox/commentDraft.ts"

export interface Draft extends Decisions {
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
      name: "refracto-drafts",
      partialize: ({ drafts }) => ({ drafts }),
      version: 1,
      migrate: (saved) => ({ drafts: dropStoryVerdicts((saved as Pick<DraftStore, "drafts">).drafts) })
    }
  )
)

/** Decisions used to be about whole stories, which says too little about each screenshot. Notes and reasons stay. */
function dropStoryVerdicts(drafts: DraftStore["drafts"]): DraftStore["drafts"] {
  return mapValues({ ...drafts }, (draft) => ({ ...draft, verdicts: {} }))
}
