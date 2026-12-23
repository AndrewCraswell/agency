import { useState, type KeyboardEvent } from "react"
import type { Mention, PeopleSearch } from "../../../../review/model.ts"
import { useMe } from "../../hooks/useMe.ts"
import { usePeopleSearch } from "../../hooks/usePeopleSearch.ts"
import {
  findMentionQuery,
  groupCandidates,
  type Candidate,
  type MentionContext,
  type MentionQuery
} from "./CommentBox.utils.ts"

const NOBODY: PeopleSearch = { people: [], groups: [], count: 0 }

export type MentionMenuState = ReturnType<typeof useMentionMenu>

/** The list of people that opens after an @, and the keys that move through it. */
export function useMentionMenu(
  context: Omit<MentionContext, "meId">,
  onPick: (query: MentionQuery, candidate: Candidate) => void
) {
  const { me } = useMe()
  const [query, setQuery] = useState<MentionQuery | null>(null)
  const [position, setPosition] = useState(0)
  const search = query?.text ?? ""
  const { found = NOBODY, isCurrent, isError, isFetching, refetch } = usePeopleSearch(search, { skip: !query })
  const groups = groupCandidates(found, search, { ...context, meId: me?.id })
  const candidates = groups.flatMap((group) => group.candidates)
  const hasNobody = isCurrent && candidates.length === 0
  const isLoading = isFetching && !isCurrent && candidates.length === 0

  function pick(candidate: Candidate) {
    if (query) {
      setQuery(null)
      onPick(query, candidate)
    }
  }

  /** Returns whether the list used the key. */
  function handleKey({ key }: KeyboardEvent): boolean {
    const active = candidates[position]

    if (!query) {
      return false
    }

    if (key === "Escape") {
      setQuery(null)

      return true
    }

    if (!active) {
      // Enter sends the comment otherwise, without the person that someone is about to mention.
      return isLoading && key === "Enter"
    }

    if (key === "ArrowDown" || key === "ArrowUp") {
      const step = key === "ArrowDown" ? 1 : -1
      setPosition((position + step + candidates.length) % candidates.length)

      return true
    }

    if (key === "Enter" || key === "Tab") {
      pick(active)

      return true
    }

    return false
  }

  return {
    // One letter that fits nobody is more likely the start of something else.
    isOpen: query !== null && !(hasNobody && query.text.length < 2),
    text: search,
    groups,
    active: candidates[position],
    isLoading,
    hasFailed: isError && !isFetching && !isCurrent,
    /** How many people fit, if the list leaves some out. */
    count: found.count > found.people.length ? found.count : null,
    refetch,
    pick,
    handleKey,
    close: () => setQuery(null),
    /** Looks at the text again after it changed. */
    follow: (text: string, caret: number, mentions: readonly Mention[]) => {
      setQuery(findMentionQuery(text, caret, mentions))
      setPosition(0)
    }
  }
}
