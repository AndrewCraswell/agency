import { uniqBy } from "es-toolkit"
import type { ComponentSummary, Picture, ProjectSummary, RunSummary } from "../model.ts"

const PICTURE_COUNT = 3

/** Describes the project that this server shows. The runs have to start with the newest. */
export function describeOwnProject(
  name: string,
  runs: readonly Pick<RunSummary, "outcome" | "startedAt">[],
  components: readonly ComponentSummary[]
): ProjectSummary {
  const waiting = runs.filter(({ outcome }) => outcome === "review")
  const [newest] = runs
  const [newestWaiting] = waiting

  return {
    id: "own",
    name,
    repository: null,
    folder: null,
    pictures: pickPictures(components),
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
