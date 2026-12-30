import { orderBy } from "es-toolkit"
import { keepBestOfGroups } from "../keepBest.ts"
import type { ComponentSummary, Picture, ProjectSummary, RunSummary } from "../model.ts"
import { hasResults } from "./findReplacedRuns.ts"

/** The ID of the project that this server shows. */
export const OWN_PROJECT = "own"

const PICTURE_COUNT = 3

export interface OwnProject {
  name: string
  storyCount: number
  runs: readonly Pick<RunSummary, "branch" | "id" | "outcome" | "startedAt">[]
  pictures: readonly Picture[]
}

/** Describes the project that this server shows. */
export function describeOwnProject({ name, storyCount, runs, pictures }: OwnProject): ProjectSummary {
  const newestFirst = orderBy(runs.filter(hasResults), ["startedAt"], ["desc"])
  const waiting = newestFirst.filter(({ outcome }) => outcome === "review")
  const [newest] = newestFirst
  const [newestWaiting] = waiting

  return {
    id: OWN_PROJECT,
    name,
    repository: null,
    folder: null,
    pictures,
    storyCount: newest ? storyCount : null,
    newestRun: newest ? { outcome: newest.outcome, startedAt: newest.startedAt } : null,
    waiting: newestWaiting ? { count: waiting.length, startedAt: newestWaiting.startedAt } : null,
    isOpen: true
  }
}

/** Picks as many kinds of components as it can, the largest picture first. */
export function choosePictures() {
  const { add, best } = keepBestOfGroups<{ kind: string; picture: Picture }>(
    PICTURE_COUNT,
    ({ kind }) => kind,
    (one, other) => areaOf(other.picture) - areaOf(one.picture)
  )

  return {
    add(this: void, { kind, picture }: Pick<ComponentSummary, "kind" | "picture">) {
      if (picture) {
        add({ kind, picture })
      }
    },
    finish: (): readonly Picture[] => best.map(({ picture }) => picture)
  }
}

function areaOf({ content, width, height }: Picture): number {
  const [, , shownWidth, shownHeight] = content ?? [0, 0, width, height]

  return shownWidth * shownHeight
}
