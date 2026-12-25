import { useState } from "react"
import type { ReviewRule } from "../../../../../../review/model.ts"
import { usePeopleSearch } from "../../../../../shared/hooks/usePeopleSearch.ts"

export interface FoundReviewer {
  kind: "group" | "person"
  id: string
  name: string
}

const MOST_PEOPLE = 5

/** Finds one person or team by name. Someone who types a whole name doesn't have to pick it from the list as well. */
export function useReviewerSearch(rule: ReviewRule | undefined) {
  const [chosen, setChosen] = useState(() => findReviewer(rule))
  const [text, setText] = useState(chosen?.name ?? "")
  // Once someone is chosen, the list offers everyone again, for people who change their mind.
  const { found, isCurrent, isError, isFetching, refetch } = usePeopleSearch(chosen ? "" : text.trim())
  const groups = found?.groups.map(({ id, name }): FoundReviewer => ({ kind: "group", id, name })) ?? []

  const people = (found?.people ?? [])
    .filter(({ canOpenProject }) => canOpenProject)
    .slice(0, MOST_PEOPLE)
    .map(({ id, name }): FoundReviewer => ({ kind: "person", id, name }))

  const typed = text.trim().toLowerCase()

  return {
    text,
    groups,
    people,
    reviewer: chosen ?? [...groups, ...people].find(({ name }) => name.toLowerCase() === typed) ?? null,
    hasLoaded: isCurrent,
    isError,
    isFetching,
    retry: () => void refetch(),
    type(next: string) {
      setText(next)
      setChosen(null)
    },
    choose(reviewer: FoundReviewer) {
      setText(reviewer.name)
      setChosen(reviewer)
    }
  }
}

function findReviewer(rule: ReviewRule | undefined): FoundReviewer | null {
  switch (rule?.reviewer.kind) {
    case "group":
      return { kind: "group", id: rule.reviewer.group.id, name: rule.reviewer.group.name }
    case "person":
      return { kind: "person", id: rule.reviewer.person.id, name: rule.reviewer.person.name }
    case undefined:
    case "added":
    case "owners":
      return null
  }
}
