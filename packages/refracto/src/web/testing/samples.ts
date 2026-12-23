import { createDemoSource } from "../../../demo/createDemoSource.ts"
import type { Change, RunDetails, RunSummary, Shot } from "../../review/model.ts"

/*
 * The demo project's data, for stories of components that get theirs from a page.
 */
const source = createDemoSource()
const runs = await source.listRuns()
const accessibility = await source.loadAccessibility()

export const sampleTeam = await source.listTeam()
export const sampleComponents = await source.listComponents()
export const reviewRun = await findRun("1042")
/** Six changes that many screenshots share. */
export const wideRun = await findRun("1039")

async function findRun(id: string): Promise<RunDetails> {
  return find(await source.loadRun(id), `run ${id}`)
}

export function sampleRun(id: string): RunSummary {
  return find(
    runs.find((run) => run.id === id),
    `run ${id}`
  )
}

export function sampleChange(id: string): Change {
  return find(
    reviewRun.changes.find((change) => change.id === id),
    id
  )
}

export function sampleShot(id: string): Shot {
  return find(sampleChange(id).shots[0], `picture of ${id}`)
}

export function sampleProblem(id: string) {
  const problem = find(
    accessibility.problems.find((candidate) => candidate.id === id),
    id
  )

  return { problem, issue: find(problem.issues[0], `issue of ${id}`) }
}

function find<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined) {
    throw new Error(`The demo has no ${name}.`)
  }

  return value
}
