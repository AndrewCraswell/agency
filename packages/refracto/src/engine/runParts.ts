import type { RunRecord } from "../contracts/runRecord.ts"
import { compareText } from "./capturePlan.ts"
import type { SavedCaptures } from "./storySelection.ts"

/** One machine's share of a run that several machines capture together. The first part has index 1. */
export interface RunPart {
  index: number
  count: number
}

/**
 * What one machine captures before others help. They have to start, get the project, and hand over their results. That
 * takes up to 47 seconds on GitHub, and one machine captures about 150 stories in that time.
 */
const MOST_FOR_ONE_MACHINE = 400
/** That time is the same for two machines as for ten, so once it is spent, each one gets a small share. */
const SHARE_OF_EACH_MACHINE = 150
const MOST_MACHINES = 16

/** Divides a run into the shares that are worth a machine of their own. There is always at least one. */
export function divideRun(captures: number): RunPart[] {
  const count =
    captures <= MOST_FOR_ONE_MACHINE ? 1 : Math.min(Math.ceil(captures / SHARE_OF_EACH_MACHINE), MOST_MACHINES)

  return Array.from({ length: count }, (_value, position) => ({ index: position + 1, count }))
}

/** Names a run after its start, so that names sort from the oldest to the newest. */
export function createRunId(startedAt: Date): string {
  return startedAt.toISOString().replaceAll(/[:.]/g, "-")
}

export interface FinishedPart {
  part: RunPart
  /** Every capture of the whole run, as this machine planned it. */
  plannedKeys: readonly string[]
  run: RunRecord
  /** What this machine keeps for later runs, or null when it can't. */
  captures: SavedCaptures | null
}

/** Deals the items out in turn, so that each part gets some of every component's stories. */
export function takePart<Item>(items: readonly Item[], { index, count }: RunPart): Item[] {
  return items.filter((_item, position) => position % count === index - 1)
}

/** Joins the parts of a run into the run that one machine would have made. */
export function joinParts(parts: readonly FinishedPart[]): RunRecord {
  const ordered = parts.toSorted((a, b) => a.part.index - b.part.index)
  const first = ordered[0]

  if (!first) {
    throw new Error("There are no parts of a run to merge.")
  }

  const { count } = first.part

  if (ordered.some(({ part, run }) => part.count !== count || run.commit !== first.run.commit)) {
    throw new Error("These parts belong to different runs. Delete the old ones, then merge again.")
  }

  const found = new Set(ordered.map(({ part }) => part.index))
  const missing = Array.from({ length: count }, (_value, position) => position + 1).filter((index) => !found.has(index))

  if (missing.length > 0) {
    throw new Error(
      `The run isn't complete, because these parts of ${count} are missing: ${missing.join(", ")}. See why they failed, then run them again.`
    )
  }

  const other = ordered.find(({ run }) => run.environment.id !== first.run.environment.id)

  if (other) {
    throw new Error(
      `The machines draw stories differently, so their results can't be merged. Part ${first.part.index} ran on ${first.run.environment.id}, and part ${other.part.index} on ${other.run.environment.id}.`
    )
  }

  const runs = ordered.map(({ run }) => run)
  const results = runs.flatMap((run) => run.results).toSorted((a, b) => compareText(a.key, b.key))
  const planned = new Set(ordered.flatMap(({ plannedKeys }) => plannedKeys))
  const captured = results.filter(({ outcome }) => outcome.status !== "removed").map(({ key }) => key)

  if (captured.length !== planned.size || new Set(captured).size !== planned.size) {
    throw new Error(
      "The machines didn't capture the same Storybook, so some stories are missing or were captured twice. Build it once, and give every machine that build with `--build-dir`. With `--only-changed`, every machine also needs the same `.refracto/cache/captures.json`."
    )
  }

  const joinHosts = (read: (run: RunRecord) => readonly string[]) =>
    [...new Set(runs.flatMap(read))].toSorted(compareText)
  const startTimes = runs.map(({ startedAt }) => Date.parse(startedAt))
  const startedAt = Math.min(...startTimes)
  const finishedAt = Math.max(...runs.map(({ captureMs }, index) => startTimes[index]! + captureMs))

  return {
    ...runs.find((run) => Date.parse(run.startedAt) === startedAt)!,
    captureMs: finishedAt - startedAt,
    workers: runs.reduce((total, { workers }) => total + workers, 0),
    externalHosts: joinHosts((run) => run.externalHosts),
    unreachableHosts: joinHosts((run) => run.unreachableHosts),
    results
  }
}
