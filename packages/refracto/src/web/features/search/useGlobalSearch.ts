import { useDebouncedValue } from "@mantine/hooks"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import type { SearchKind, SearchResult } from "../../../review/model.ts"
import { useGetRunsQuery, useLazySearchQuery, useSearchQuery } from "../../shared/api/reviewApi.ts"
import { useMe } from "../../shared/hooks/useMe.ts"
import { useProjectKey } from "../../shared/hooks/useProjectKey.ts"
import { NO_PROJECT, useRecentlyOpened, type OpenedResult } from "../../shared/state/recentlyOpened.ts"
import { useOpenResult } from "./useOpenResult.ts"

export interface GlobalSearchOptions {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** Called when someone opened something. */
  onLeave: () => void
}

/** Shorter than the time between two letters of someone who types slowly. */
const TYPING_MS = 150

const NOTHING_OPENED: readonly OpenedResult[] = []
const MOST_WAITING = 3
const MOST_OPENED = 5

export type GlobalSearchState = ReturnType<typeof useGlobalSearch>

/** What the search shows, and the keys that move through it while the caret stays in the box. */
export function useGlobalSearch({ isOpen, onOpenChange, onLeave }: GlobalSearchOptions) {
  const { isMe } = useMe()
  const openResult = useOpenResult()
  const [text, setText] = useState("")
  const [kind, setKind] = useState<SearchKind | null>(null)
  const [position, setPosition] = useState(0)
  const wanted = text.trim()
  const [settled] = useDebouncedValue(wanted, TYPING_MS)
  const isSearching = wanted !== "" || kind !== null
  // Right after the first letter, there is nothing to look for yet.
  const canAsk = isSearching && (settled !== "" || kind !== null)
  const search = useSearchQuery({ text: settled, kind }, { skip: !isOpen || !canAsk })
  const runs = useGetRunsQuery(undefined, { skip: !isOpen || isSearching })
  const [searchNow] = useLazySearchQuery()
  const projectKey = useProjectKey() ?? NO_PROJECT
  const opened = useRecentlyOpened((store) => store.opened[projectKey] ?? NOTHING_OPENED)
  /** The search whose best match opens as soon as it is there. */
  const awaited = useRef<symbol | null>(null)

  // Whoever closes the search or looks for something else doesn't want to go there anymore.
  useEffect(
    () => () => {
      awaited.current = null
    },
    [isOpen, text, kind]
  )

  // While the next results load, the last ones stay, unless they are of another kind.
  const found = search.currentData ?? (search.data?.query.kind === kind ? search.data : undefined)
  const isCurrent = found?.query.text === wanted

  const waiting = (runs.data ?? [])
    .filter(
      ({ outcome, reviewers }) =>
        outcome === "review" && reviewers.some(({ person, state }) => state === "waiting" && isMe(person))
    )
    .slice(0, MOST_WAITING)
    .map((run): SearchResult => ({ kind: "pullRequests", run }))

  const recent = opened.slice(0, MOST_OPENED)
  const results = isSearching ? (found?.results ?? []) : [...waiting, ...recent]
  const active = results[Math.min(position, results.length - 1)]

  function clear() {
    setText("")
    setKind(null)
    setPosition(0)
  }

  function open(result: SearchResult) {
    onOpenChange(false)
    clear()
    onLeave()
    openResult(result)
  }

  /** Enter can come before the results of the last letters. */
  async function openFirst() {
    const request = Symbol(wanted)
    awaited.current = request
    const { data } = await searchNow({ text: wanted, kind }, true)
    const [first] = data?.results ?? []

    if (first && awaited.current === request) {
      open(first)
    }
  }

  function move(step: number) {
    setPosition((Math.min(position, results.length - 1) + step + results.length) % results.length)
  }

  function handleKeyDown(event: KeyboardEvent) {
    const { key } = event

    if (event.nativeEvent.isComposing) {
      return
    }

    if (key === "Backspace" && text === "" && kind) {
      setKind(null)
      setPosition(0)

      return
    }

    if (!isOpen) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter") {
        onOpenChange(true)
      }

      return
    }

    // Only the ones that someone opened recently are beside each other.
    const isBeside = active !== undefined && !isSearching && text === "" && results.indexOf(active) >= waiting.length
    const isNext = key === "ArrowDown" || (key === "ArrowRight" && isBeside)
    const isPrevious = key === "ArrowUp" || (key === "ArrowLeft" && isBeside)

    if (key === "Enter" && isSearching && !isCurrent) {
      void openFirst()
    } else if (key === "Enter" && active) {
      open(active)
    } else if ((isNext || isPrevious) && results.length > 0) {
      event.preventDefault()
      move(isNext ? 1 : -1)
    }
  }

  return {
    text,
    kind,
    isSearching,
    /** Undefined until the first results are there. */
    found,
    waiting,
    recent,
    active,
    isLoading: isSearching ? !found && !search.isError : runs.isLoading,
    hasFailed: isSearching && search.isError && !found,
    isRetrying: search.isFetching,
    retry: search.refetch,
    open,
    clear,
    handleKeyDown,
    changeText: (next: string) => {
      setText(next)
      setPosition(0)
      onOpenChange(true)
    },
    chooseKind: (next: SearchKind | null) => {
      setKind(next)
      setPosition(0)
    }
  }
}
