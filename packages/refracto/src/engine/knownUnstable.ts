import type { RunRecord, StoryOutcome, StoryResult, VisualResult } from "../contracts/runRecord.ts"

type ChangedVisual = Extract<VisualResult, { status: "changed" }>

type ChangedOutcome = Extract<StoryOutcome, { status: "captured" }> & { visual: ChangedVisual }

/** Whether a story changed and its two captures agreed. They can agree by chance, so the story may still be unstable. */
export function isAgreedChange(outcome: StoryOutcome): outcome is ChangedOutcome {
  return outcome.status === "captured" && outcome.visual.status === "changed" && !outcome.visual.unstable
}

/**
 * Marks each changed story that an earlier run found unstable with the baseline it still has. `earlier` holds the saved
 * runs, newest first.
 */
export function markKnownUnstable(results: readonly StoryResult[], earlier: readonly RunRecord[]): StoryResult[] {
  const runIds = new Map<string, string>()

  for (const run of earlier) {
    for (const { key, outcome } of run.results) {
      for (const image of outcome.status === "captured" ? findUnreliableImages(outcome.visual) : []) {
        const entry = `${key} ${image}`
        runIds.set(entry, runIds.get(entry) ?? run.id)
      }
    }
  }

  return results.map((result) => {
    const { key, outcome } = result
    const unstableInRun = isAgreedChange(outcome) ? runIds.get(`${key} ${outcome.visual.baseline}`) : undefined

    return isAgreedChange(outcome) && unstableInRun
      ? { ...result, outcome: { ...outcome, visual: { ...outcome.visual, unstable: true, unstableInRun } } }
      : result
  })
}

/** Lists the images that a story didn't reliably match. Any of them can be the baseline of a later run. */
function findUnreliableImages(visual: VisualResult): string[] {
  if (!visual.unstable) {
    return []
  }

  if (visual.status !== "changed") {
    return [visual.image]
  }

  // When only an earlier run found the story unstable, nothing is known against the new image. Listing it would keep the
  // mark forever, however many new images someone approves.
  return visual.unstableInRun ? [visual.baseline] : [visual.baseline, visual.image]
}
