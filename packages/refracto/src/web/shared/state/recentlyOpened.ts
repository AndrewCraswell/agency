import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { Project, SearchResult } from "../../../review/model.ts"
import { projectAddress } from "../projectAddress.ts"

/** What people come back to. Runs aren't in it, because those that matter wait for a review. */
export type OpenedResult = Exclude<SearchResult, { kind: "commits" | "pullRequests" }>

interface RecentlyOpenedStore {
  /** The newest first, for each project. Projects on someone's own computer often share an address, and so this list. */
  opened: Readonly<Record<string, readonly OpenedResult[]>>
  add: (projectKey: string, result: OpenedResult) => void
}

/** Someone who reviews many stories in a row still finds the project and the team that they opened before. */
const MOST_OF_ONE_KIND = 3

/** What someone opened on this device, with everything that it takes to show it again. */
export const useRecentlyOpened = create<RecentlyOpenedStore>()(
  persist(
    (set) => ({
      opened: {},
      add: (projectKey, result) =>
        set(({ opened }) => {
          const before = opened[projectKey] ?? []
          const next = [result, ...before.filter((other) => identifyResult(other) !== identifyResult(result))]

          const kept = next.filter(
            ({ kind }, index) => next.slice(0, index).filter((other) => other.kind === kind).length < MOST_OF_ONE_KIND
          )

          return { opened: { ...opened, [projectKey]: kept } }
        })
    }),
    {
      name: "refracto-recently-opened",
      partialize: ({ opened }) => ({ opened }),
      version: 2,
      // Drops what was saved before the last change to its shape.
      migrate: () => ({ opened: {} })
    }
  )
)

/** The key of what someone opened on a page without a project. */
export const NO_PROJECT = ""

/** Two projects can have the same name, but not at the same address and in the same folder. */
export function projectKeyOf({ folder, name }: Pick<Project, "folder" | "name">): string {
  return `${projectAddress} ${folder} ${name}`
}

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
