import type { SearchResults } from "./model.ts"
import type { ReviewSource } from "./source.ts"

const MOST_RESULTS = 4

/** Finds runs, changes that wait for a review, and components. Without any text, it suggests the newest ones. */
export async function search(source: ReviewSource, text: string): Promise<SearchResults> {
  const wanted = text.trim().toLowerCase()
  const matches = (value: string) => value.toLowerCase().includes(wanted)
  const [runs, components] = await Promise.all([source.listRuns(), source.listComponents()])
  const inReview = wanted ? runs.filter(({ outcome, unit }) => outcome === "review" && unit === "story") : []
  const details = await Promise.all(inReview.map(({ id }) => source.loadRun(id)))

  return {
    runs: runs
      .filter(({ title, branch, author, pullRequest }) =>
        matches([title, branch, pullRequest?.number, author?.name].join(" "))
      )
      .slice(0, MOST_RESULTS)
      .map(({ id, title }) => ({ id, title })),
    changes: details
      .flatMap((run) =>
        (run?.changes ?? []).map(({ id, title, subtitle }) => ({
          runId: run?.id ?? "",
          changeId: id,
          name: `${title} ${subtitle}`
        }))
      )
      .filter(({ name }) => matches(name))
      .slice(0, MOST_RESULTS),
    components: components
      .filter(({ name }) => matches(name))
      .slice(0, MOST_RESULTS)
      .map(({ id, name }) => ({ id, name }))
  }
}
