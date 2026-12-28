import { useDebouncedValue } from "@mantine/hooks"
import { useState } from "react"
import type { Branch } from "../../../../../review/model.ts"
import { useFindBranchesQuery } from "../../../../shared/api/reviewApi.ts"

/** GitHub answers each search, so this waits until someone stops typing. */
const TYPING_MS = 250

/** Finds a branch by a part of its name. The main branch is chosen until someone picks another one. */
export function useBranchSearch() {
  const [choice, setChoice] = useState<Branch>()
  /** Null while the list is closed, and the field says what is chosen. */
  const [search, setSearch] = useState<string | null>(null)
  const text = search?.trim() ?? ""
  const [settled] = useDebouncedValue(text, TYPING_MS)
  const newest = useFindBranchesQuery("", { refetchOnMountOrArgChange: true })
  const { currentData, data, error, isFetching, refetch } = useFindBranchesQuery(text ? settled : "")
  const branch = choice ?? newest.data?.find(({ isMain }) => isMain)

  return {
    branch,
    /** While the next branches load, those of the earlier ones that still fit stay, so that the list doesn't flicker. */
    branches: (currentData ?? data ?? []).filter(({ name }) => name.toLowerCase().includes(text.toLowerCase())),
    value: search ?? branch?.name ?? "",
    text,
    hasLoaded: currentData !== undefined && (text === settled || text === ""),
    /** Without the first branches, there is nothing to choose from. */
    problem: newest.data ? null : newest.error,
    isFirstLoad: !newest.data && !newest.error,
    isError: error !== undefined && !isFetching,
    isRetrying: newest.isFetching,
    retry: () => void refetch(),
    retryAll: () => void newest.refetch(),
    /** While the list is closed, the field has the chosen branch in it, and someone who types there wants another one. */
    type(typed: string) {
      const chosen = search === null ? (branch?.name ?? "") : ""
      setSearch(typed.startsWith(chosen) ? typed.slice(chosen.length) : typed)
    },
    /** Opening the list makes room for a search. Closing it brings back what is chosen. */
    setOpen: (isOpen: boolean) => setSearch((current) => (isOpen ? (current ?? "") : null)),
    choose(name: string | undefined) {
      const found = data?.find((candidate) => candidate.name === name)

      if (found) {
        setChoice(found)
        setSearch(null)
      }
    }
  }
}

export type BranchSearch = ReturnType<typeof useBranchSearch>
