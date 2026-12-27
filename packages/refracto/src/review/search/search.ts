import { countBy, mapValues, orderBy, uniqBy } from "es-toolkit"
import type { SearchKind, SearchQuery, SearchResult, SearchResults } from "../model.ts"
import type { ReviewSource } from "../source.ts"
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
export async function search(source: ReviewSource, { text, kind }: SearchQuery): Promise<SearchResults> {
  const { findStoryPicture, ...searchable } = await source.loadSearchable()
  const candidates = listCandidates(searchable)
  const matches = findMatches(candidates, text)
  const similarText = matches.length === 0 ? findSimilarText(text, candidates) : null
  const similar = similarText === null ? [] : findMatches(candidates, similarText)
  const closest = matches.length > 0 ? matches : similar
  const ofKind = closest.filter(({ candidate }) => candidate.result.kind === kind)
  const isElsewhere = kind !== null && ofKind.length === 0 && closest.length > 0
  const shown = ofKind.length > 0 ? sortByRank(ofKind).slice(0, MOST_OF_ONE_KIND) : pickMixed(closest)

  return {
    query: { text, kind },
    counts: countKinds(matches),
    results: await Promise.all(
      shown.map(async ({ candidate: { result } }): Promise<SearchResult> =>
        result.kind === "stories" ? { ...result, picture: await findStoryPicture(result.story.id) } : result
      )
    ),
    // All words can be right, and still no name has all of them.
    correctedText: similar.length > 0 ? similarText : null,
    isElsewhere
  }
}

function findMatches(candidates: readonly Candidate[], text: string): Match[] {
  return candidates.flatMap((candidate) => {
    const rank = rankMatch(candidate, text)

    return rank === null ? [] : [{ candidate, rank }]
  })
}

function sortByRank(matches: readonly Match[]): Match[] {
  return orderBy(matches, [({ rank }) => rank], ["asc"])
}

/** Picks the best one of every kind, and then the best ones that are left. What has exactly this name leads. */
function pickMixed(matches: readonly Match[]): Match[] {
  const placeOf = ({ candidate }: Match) => MIXED_ORDER.indexOf(candidate.result.kind)
  const ranked = orderBy(matches, [({ rank }) => rank, placeOf], ["asc", "asc"])
  const best = uniqBy(ranked, ({ candidate }) => candidate.result.kind)
  const picked = [...best, ...ranked.filter((match) => !best.includes(match))].slice(0, MOST_MIXED)

  return orderBy(picked, [({ rank }) => rank > 0, placeOf, ({ rank }) => rank], ["asc", "asc", "asc"])
}

function countKinds(matches: readonly Match[]): SearchResults["counts"] {
  const found = countBy(matches, ({ candidate }) => candidate.result.kind)
  const none = { projects: 0, teams: 0, pullRequests: 0, commits: 0, components: 0, stories: 0 }

  return mapValues(none, (_, kind) => found[kind] ?? 0)
}
