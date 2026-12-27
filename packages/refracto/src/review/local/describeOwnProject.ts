import { orderBy, uniqBy } from "es-toolkit"
import type { ComponentSummary, Picture, ProjectSummary, RunSummary } from "../model.ts"
import { findReplacedRuns, hasResults } from "./findReplacedRuns.ts"

const PICTURE_COUNT = 3

export interface OwnProject {
  name: string
  storyCount: number
  runs: readonly Pick<RunSummary, "branch" | "id" | "outcome" | "startedAt">[]
  components: readonly ComponentSummary[]
}

/** Describes the project that this server shows. */
export function describeOwnProject({ name, storyCount, runs, components }: OwnProject): ProjectSummary {
  const replaced = findReplacedRuns(runs)
  const newestFirst = orderBy(runs.filter(hasResults), ["startedAt"], ["desc"])
  const waiting = newestFirst.filter(({ id, outcome }) => outcome === "review" && !replaced.has(id))
  const [newest] = newestFirst
  const [newestWaiting] = waiting

  return {
    id: "own",
    name,
    repository: null,
    folder: null,
    pictures: pickPictures(components),
    storyCount: newest ? storyCount : null,
    newestRun: newest ? { outcome: newest.outcome, startedAt: newest.startedAt } : null,
    waiting: newestWaiting ? { count: waiting.length, startedAt: newestWaiting.startedAt } : null,
    isOpen: true
  }
}

/** Shows as many kinds of components as it can, the largest picture first. */
function pickPictures(components: readonly ComponentSummary[]): Picture[] {
  const largestFirst = components
    .flatMap(({ kind, picture }) => (picture ? [{ kind, picture }] : []))
    .toSorted((left, right) => areaOf(right.picture) - areaOf(left.picture))

  return uniqBy(largestFirst, ({ kind }) => kind)
    .slice(0, PICTURE_COUNT)
    .map(({ picture }) => picture)
}

function areaOf({ content, width, height }: Picture): number {
  const [, , shownWidth, shownHeight] = content ?? [0, 0, width, height]

  return shownWidth * shownHeight
}
