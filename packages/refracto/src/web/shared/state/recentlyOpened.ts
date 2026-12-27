import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { SearchResult } from "../../../review/model.ts"

/** What people come back to. Runs aren't in it, because those that matter wait for a review. */
export type OpenedResult = Exclude<SearchResult, { kind: "commits" | "pullRequests" }>

interface RecentlyOpenedStore {
  /** The newest first. */
  opened: readonly OpenedResult[]
  add: (result: OpenedResult) => void
}

/** Someone who reviews many stories in a row still finds the project and the team that they opened before. */
const MOST_OF_ONE_KIND = 3

/** What someone opened on this device, with everything that it takes to show it again. */
export const useRecentlyOpened = create<RecentlyOpenedStore>()(
  persist(
    (set) => ({
      opened: [],
      add: (result) =>
        set(({ opened }) => {
          const next = [result, ...opened.filter((other) => identifyResult(other) !== identifyResult(result))]

          return {
            opened: next.filter(
              ({ kind }, index) => next.slice(0, index).filter((other) => other.kind === kind).length < MOST_OF_ONE_KIND
            )
          }
        })
    }),
    {
      name: "refracto-recently-opened",
      partialize: ({ opened }) => ({ opened }),
      version: 1,
      // Drops what was saved before the last change to its shape.
      migrate: () => ({ opened: [] })
    }
  )
)

/** Tells a result from every other one. */
export function identifyResult(result: SearchResult): string {
  return `${result.kind}-${findId(result)}`
}

function findId(result: SearchResult): string {
  switch (result.kind) {
    case "projects":
      return result.project.id
    case "teams":
      return result.team.id
    case "components":
      return result.component.id
    case "stories":
      return result.story.id
    case "commits":
    case "pullRequests":
      return result.run.id
  }
}
