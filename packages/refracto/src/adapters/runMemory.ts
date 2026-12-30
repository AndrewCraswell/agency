import { chunk, sum, takeWhile } from "es-toolkit"
import type { ObjectVersion } from "../contracts/objectStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { measureRuns, shareRuns } from "./shareRuns.ts"

/** While a run is read, it is in memory as text, too. So this doesn't read all of them together. */
const READS_AT_ONCE = 3

export interface ReadRun {
  version: string
  run: RunRecord
}

interface KnownRun {
  version: string
  /** Null when there was no room for it. Its size stays, so that nobody reads it again in vain. */
  run: RunRecord | null
  /** About what the run needs, without what newer ones have, too. */
  bytes: number
}

type KnownRuns = Map<string, KnownRun>

export interface ProjectRuns {
  /**
   * Returns the runs with these names, the newest first, and reads only those that have changed. When they need too much
   * memory, the oldest ones are missing.
   */
  list(
    this: void,
    versions: readonly ObjectVersion[],
    read: (key: string) => Promise<ReadRun | null>
  ): Promise<RunRecord[]>
  /** Returns the run if it is in memory and hasn't changed. */
  find(this: void, version: ObjectVersion): RunRecord | null
  /** Remembers a run that was read for another reason, if there is room, until a list shows that it isn't a new one. */
  keep(this: void, key: string, fresh: ReadRun): RunRecord
}

export interface RunMemory {
  openProject(this: void): ProjectRuns
}

/**
 * Remembers the newest runs, for all projects of a server together. When they need more than `mostBytes`, the projects that
 * nobody has looked at for the longest time go first, and then the oldest runs of the project that needs the room.
 */
export function createRunMemory(mostBytes = Number.POSITIVE_INFINITY): RunMemory {
  /** What each project needs. The one that was used last is at the end. */
  const projects = new Map<KnownRuns, number>()

  function makeRoomFor(project: KnownRuns, bytes: number) {
    projects.delete(project)
    projects.set(project, bytes)

    for (const oldest of projects.keys()) {
      if (oldest === project || sum([...projects.values()]) <= mostBytes) {
        return
      }

      oldest.clear()
      projects.delete(oldest)
    }
  }

  return {
    openProject() {
      const known: KnownRuns = new Map()
      let mostListed = 0
      let hasChanged = false

      function remember(key: string, one: KnownRun) {
        if (known.get(key) !== one) {
          known.set(key, one)
          hasChanged = true
        }
      }

      function forget(key: string) {
        known.delete(key)
        hasChanged = true
      }

      /**
       * Measures all runs again after a change, because a run that is gone can have left something in the others. Those that
       * don't fit lose their results, the oldest ones first.
       */
      function makeRoom() {
        const bytes = hasChanged ? leaveOutOldest(known, mostBytes) : (projects.get(known) ?? 0)
        hasChanged = false
        makeRoomFor(known, bytes)
      }

      function keep(key: string, { version, run }: ReadRun): RunRecord {
        const found = known.get(key)

        if (found?.version === version && found.run) {
          return found.run
        }

        const shared = shareRuns(getRuns(known))(run)
        remember(key, { version, run: shared, bytes: 0 })
        makeRoom()

        // Only a list needs to know what there was no room for.
        if (!found && !known.get(key)?.run) {
          forget(key)
        }

        return shared
      }

      async function list(...[versions, read]: Parameters<ProjectRuns["list"]>): Promise<RunRecord[]> {
        // A list of fewer runs than before says nothing about the others.
        if (versions.length >= mostListed) {
          const listed = new Map(versions.map(({ key, version }) => [key, version]))
          mostListed = versions.length
          ;[...known].filter(([key, { version }]) => listed.get(key) !== version).forEach(([key]) => forget(key))
        }

        // While this waits for the store, another project can take the room of this one.
        const before = new Map(known)

        const find = ({ key, version }: ObjectVersion) =>
          [known.get(key), before.get(key)].find((one) => one?.version === version)

        const runs: RunRecord[] = []

        for (const some of chunk(takeFitting(versions, find, mostBytes), READS_AT_ONCE)) {
          const stored = await Promise.all(some.map(async (one) => (find(one)?.run ? null : read(one.key))))
          let share: ReturnType<typeof shareRuns> | undefined
          const added = new Map<string, RunRecord>()

          for (const [index, one] of some.entries()) {
            // Another request can have read it in the meantime.
            let found = find(one)
            const fresh = stored[index]

            if (!found?.run && fresh) {
              share ??= shareRuns(getRuns(known))
              found = { version: fresh.version, run: share(fresh.run), bytes: 0 }
            }

            if (found?.run) {
              remember(one.key, found)
              added.set(one.key, found.run)
            }
          }

          makeRoom()

          for (const [key, run] of added) {
            if (!known.get(key)?.run && runs.length > 0) {
              return runs
            }

            runs.push(run)
          }
        }

        return runs
      }

      return {
        list,
        find({ key, version }) {
          const found = known.get(key)

          return found?.version === version ? found.run : null
        },
        keep
      }
    }
  }
}

const getRuns = (known: KnownRuns) => [...known.values()].flatMap(({ run }) => run ?? [])

/** Leaves out the runs from the first one on that is known not to fit. */
function takeFitting(
  versions: readonly ObjectVersion[],
  find: (one: ObjectVersion) => KnownRun | undefined,
  mostBytes: number
): ObjectVersion[] {
  let bytes = 0

  return takeWhile([...versions], (one) => {
    const found = find(one)
    const isFirst = bytes === 0
    bytes += found?.bytes ?? 0

    return found?.run !== null || isFirst || bytes <= mostBytes
  })
}

/** Returns what the runs need that are left. The newest one always stays. */
function leaveOutOldest(known: KnownRuns, mostBytes: number): number {
  const measureRun = measureRuns()
  let total = 0
  let isFull = false

  // A store lists the runs in the order of their names, the newest first.
  for (const [key, one] of [...known].toSorted(([a], [b]) => (a < b ? -1 : 1))) {
    if (!one.run) {
      continue
    }

    const bytes = measureRun(one.run)
    isFull ||= total > 0 && total + bytes > mostBytes
    total += isFull ? 0 : bytes
    known.set(key, { version: one.version, run: isFull ? null : one.run, bytes })
  }

  return total
}
