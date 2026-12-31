import type { RowDecision, StorySearch } from "./model.ts"
import type { ReviewGroupId } from "./storyGroups.ts"

/** Apply individual edits before the blanket approval. An edited row already accounts for that approval. */
export function projectRow(
  id: string,
  row: RowDecision,
  search: Pick<StorySearch, "edits" | "approveAll">,
  hasRejection: boolean
): RowDecision {
  if (search.edits && Object.hasOwn(search.edits, id)) {
    return search.edits[id]!
  }

  if (!search.approveAll || !row.ready.length) {
    return row
  }

  const waiting = row.waiting.filter((mode) => !row.ready.includes(mode))

  return waiting.length
    ? { ...row, waiting, ready: [] }
    : { ...row, waiting, ready: [], verdict: hasRejection ? "rejected" : "approved", group: "done", block: null }
}

/** Start a new page between components once it has enough rows. The wire limit is 200 even for one component. */
export function groupPages() {
  const pages: Partial<Record<ReviewGroupId, number[]>> = {}
  const last: Partial<Record<ReviewGroupId, string>> = {}

  function add(group: ReviewGroupId, title: string, index: number) {
    const starts = (pages[group] ??= [0])
    const size = index - starts.at(-1)!

    if (size === 200 || (size >= 24 && last[group] !== title)) {
      starts.push(index)
    }

    last[group] = title
  }

  return { pages, add }
}
