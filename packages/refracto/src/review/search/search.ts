import { mapValues, orderBy, uniqBy } from "es-toolkit"
import { keepBest } from "../keepBest.ts"
import type { SearchKind, SearchQuery, SearchResult, SearchResults } from "../model.ts"
import type { StreamedSource } from "../streamedSource.ts"
import { relist } from "../streamJson.ts"
import { findSimilarText } from "./findSimilarText.ts"
import { listCandidates, type Candidate } from "./listCandidates.ts"
import { rankMatch } from "./rankMatch.ts"

/** In a mix, a kind with few entries comes before one with many. */
const MIXED_ORDER: readonly SearchKind[] = ["teams", "projects", "pullRequests", "components", "stories", "commits"]

/** Fits below the box without scrolling. */
const MOST_MIXED = 6
const MOST_OF_ONE_KIND = 50

interface Match {
  candidate: Candidate
  rank: number
}

/**
 * Finds projects, teams, pull requests, commits, components, and stories. When nothing matches, it looks for other kinds
 * first, and then for a similar text.
 */
export async function search(source: StreamedSource, { text, kind }: SearchQuery): Promise<SearchResults> {
  const { findStoryPicture, ...searchable } = await source.loadSearchable()
  const candidates = relist(() => listCandidates(searchable))
  const matches = await findMatches(candidates, text)
  const isFound = matches.best.length > 0
  const similarText = isFound ? null : await findSimilarText(text, candidates)
  const similar = similarText === null ? null : await findMatches(candidates, similarText)
  const closest = isFound ? matches.best : (similar?.best ?? [])
  const ofKind = closest.filter(({ candidate }) => candidate.result.kind === kind)
  const isElsewhere = kind !== null && ofKind.length === 0 && closest.length > 0
  const shown = ofKind.length > 0 ? ofKind : pickMixed(closest)

  return {
    query: { text, kind },
    counts: matches.counts,
    results: await Promise.all(
      shown.map(async ({ candidate: { result } }): Promise<SearchResult> =>
        result.kind === "stories" ? { ...result, picture: await findStoryPicture(result.story.id) } : result
      )
    ),
    // All words can be right, and still no name has all of them.
    correctedText: similar && similar.best.length > 0 ? similarText : null,
    isElsewhere
  }
}

interface Matches {
  counts: SearchResults["counts"]
  /** The best ones of every kind. More of one kind never show. */
  best: readonly Match[]
}

async function findMatches(candidates: AsyncIterable<Candidate>, text: string): Promise<Matches> {
  const counts = { projects: 0, teams: 0, pullRequests: 0, commits: 0, components: 0, stories: 0 }

  const best = mapValues(counts, () => keepBest<Match>(MOST_OF_ONE_KIND, (one, other) => one.rank - other.rank))

  for await (const candidate of candidates) {
    const rank = rankMatch(candidate, text)

    if (rank !== null) {
      const { kind } = candidate.result
      counts[kind] += 1
      best[kind].add({ candidate, rank })
    }
  }

  return { counts, best: Object.values(best).flatMap((ofKind) => ofKind.best) }
}

/** Picks the best one of every kind, and then the best ones that are left. What has exactly this name leads. */
function pickMixed(matches: readonly Match[]): Match[] {
  const placeOf = ({ candidate }: Match) => MIXED_ORDER.indexOf(candidate.result.kind)
  const ranked = orderBy(matches, [({ rank }) => rank, placeOf], ["asc", "asc"])
  const best = uniqBy(ranked, ({ candidate }) => candidate.result.kind)
  const picked = [...best, ...ranked.filter((match) => !best.includes(match))].slice(0, MOST_MIXED)

  return orderBy(picked, [({ rank }) => rank > 0, placeOf, ({ rank }) => rank], ["asc", "asc", "asc"])
}
