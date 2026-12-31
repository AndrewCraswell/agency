import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { compareText } from "./capturePlan.ts"
import type { SavedCaptures, CaptureFile } from "./storySelection.ts"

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

/** How many results to hand on at the same time, once a story ends. */
const RESULTS_AT_ONCE = 250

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
  captures: CaptureFile | null
}

/** A part whose results are still on disk, because all parts together have more than fit into memory. */
export interface OpenedPart extends Pick<FinishedPart, "part"> {
  captures: SavedCaptures | null
  /** What this machine planned for the whole run. The hash is the same when another machine planned the same. */
  plan: { count: number; hash: string }
  /** The run without its results. */
  run: RunRecord
  /** How much text the run is, with its results. */
  characters: number
  /** Reads the results in the order of their keys, a few at a time. This can happen more than once. */
  readResults(this: void): AsyncIterable<readonly StoryResult[]>
}

/** Deals the items out in turn, so that each part gets some of every component's stories. */
export function takePart<Item>(items: readonly Item[], { index, count }: RunPart): Item[] {
  return items.filter((_item, position) => position % count === index - 1)
}

interface JoinedParts {
  /** The run without its results. */
  head: RunRecord
  /** Reads the results of all parts in the order of their keys, a few at a time. Those of a story come together. */
  readResults(this: void): AsyncIterable<readonly StoryResult[]>
}

/** Joins the parts of a run into the run that one machine would have made. */
export function joinParts(parts: readonly OpenedPart[]): JoinedParts {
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

  const joinHosts = (read: (run: RunRecord) => readonly string[]) =>
    [...new Set(runs.flatMap(read))].toSorted(compareText)

  const startTimes = runs.map(({ startedAt }) => Date.parse(startedAt))
  const startedAt = Math.min(...startTimes)
  const finishedAt = Math.max(...runs.map(({ captureMs }, index) => startTimes[index]! + captureMs))

  const head = {
    ...runs.find((run) => Date.parse(run.startedAt) === startedAt)!,
    captureMs: finishedAt - startedAt,
    workers: runs.reduce((total, { workers }) => total + workers, 0),
    externalHosts: joinHosts((run) => run.externalHosts),
    unreachableHosts: joinHosts((run) => run.unreachableHosts),
    results: [],
    passedRules: Object.assign({}, ...runs.map(({ passedRules }) => passedRules))
  }

  return { head, readResults: () => joinResults(ordered) }
}

/** Checks on the way that the machines captured exactly what they planned together. */
async function* joinResults(parts: readonly OpenedPart[]): AsyncGenerator<readonly StoryResult[], void> {
  const [first] = parts
  let captured = 0
  let last: StoryResult | null = null
  let results: StoryResult[] = []

  if (parts.some(({ plan }) => plan.hash !== first?.plan.hash)) {
    throw describeOtherStorybook()
  }

  for await (const result of mergeInOrder(parts.map(({ readResults }) => readResults()))) {
    if (last && compareText(last.key, result.key) >= 0) {
      throw describeOtherStorybook()
    }

    if (results.length >= RESULTS_AT_ONCE && last?.storyId !== result.storyId) {
      yield results
      results = []
    }

    captured += result.outcome.status === "removed" ? 0 : 1
    results.push(result)
    last = result
  }

  if (captured !== first?.plan.count) {
    throw describeOtherStorybook()
  }

  if (results.length > 0) {
    yield results
  }
}

const describeOtherStorybook = () =>
  new Error(
    "The machines didn't capture the same Storybook, so some stories are missing or were captured twice. Build it once, and give every machine that build with `--build-dir`."
  )

interface Reading {
  batches: AsyncIterator<readonly StoryResult[]>
  batch: readonly StoryResult[]
  position: number
}

/** Reads sorted lists side by side, and always takes the first of what comes next in them. */
async function* mergeInOrder(
  lists: readonly AsyncIterable<readonly StoryResult[]>[]
): AsyncGenerator<StoryResult, void> {
  const readings = lists.map((list): Reading => ({ batches: list[Symbol.asyncIterator](), batch: [], position: 0 }))
  let open: Reading[] = []

  /** Gets the next batch. Returns whether there was one. */
  async function refill(reading: Reading): Promise<boolean> {
    do {
      const { done, value } = await reading.batches.next()

      if (done) {
        return false
      }

      Object.assign(reading, { batch: value, position: 0 })
    } while (reading.batch.length === 0)

    return true
  }

  const nextIn = ({ batch, position }: Reading) => batch[position]!

  try {
    for (const reading of readings) {
      if (await refill(reading)) {
        open.push(reading)
      }
    }

    while (open.length > 0) {
      const reading = open.reduce((one, other) => (compareText(nextIn(other).key, nextIn(one).key) < 0 ? other : one))

      yield nextIn(reading)
      reading.position += 1

      if (reading.position === reading.batch.length && !(await refill(reading))) {
        open = open.filter((other) => other !== reading)
      }
    }
  } finally {
    await Promise.all(readings.map(async ({ batches }) => batches.return?.()))
  }
}
