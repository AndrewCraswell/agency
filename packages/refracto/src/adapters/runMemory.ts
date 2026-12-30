import { chunk, sumBy, takeWhile } from "es-toolkit"
import type { ObjectVersion } from "../contracts/objectStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { shareRuns, type SharedRun } from "./shareRuns.ts"

/** While a run is read, it is in memory as text, too. So this doesn't read all of them together. */
const READS_AT_ONCE = 4

export interface ReadRun {
  version: string
  run: RunRecord
}

interface KnownRun extends Pick<SharedRun, "bytes"> {
  version: string
  /** Null when there was no room for it. Its size stays, so that nobody reads it again in vain. */
  run: RunRecord | null
}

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
  /** Remembers a run that was read for another reason, until a list shows that it isn't one of the newest. */
  keep(this: void, key: string, fresh: ReadRun): RunRecord
}

export interface RunMemory {
  openProject(this: void): ProjectRuns
}

/**
 * Remembers the newest runs, for all projects of a server together. When they need more than `mostBytes`, the projects that
 * nobody has looked at for the longest time go first.
 */
export function createRunMemory(mostBytes = Number.POSITIVE_INFINITY): RunMemory {
  /** The project that was used last is at the end. */
  const projects = new Set<Map<string, KnownRun>>()

  function makeRoomFor(project: Map<string, KnownRun>) {
    projects.delete(project)
    projects.add(project)

    for (const oldest of projects) {
      if (oldest === project || sumBy([...projects], measureProject) <= mostBytes) {
        return
      }

      oldest.clear()
      projects.delete(oldest)
    }
  }

  return {
    openProject() {
      const known = new Map<string, KnownRun>()
      let mostListed = 0

      const find = ({ key, version }: ObjectVersion) => {
        const found = known.get(key)

        return found?.version === version ? found : undefined
      }

      const startSharing = () => shareRuns([...known.values()].flatMap(({ run }) => run ?? []))

      function keep(key: string, fresh: ReadRun): RunRecord {
        const found = find({ key, version: fresh.version })

        if (found?.run) {
          return found.run
        }

        const shared = startSharing()(fresh.run)
        known.set(key, { version: fresh.version, ...shared })
        makeRoomFor(known)

        return shared.run
      }

      async function list(...[versions, read]: Parameters<ProjectRuns["list"]>) {
        let bytes = 0

        const fitting = takeWhile([...versions], (one) => {
          const found = find(one)
          bytes += found?.bytes ?? 0

          return found?.run !== null || bytes <= mostBytes
        })

        const runs: RunRecord[] = []
        bytes = 0

        for (const some of chunk(fitting, READS_AT_ONCE)) {
          const stored = await Promise.all(some.map(async (one) => (find(one)?.run ? null : read(one.key))))
          let share: ReturnType<typeof shareRuns> | undefined

          for (const [index, one] of some.entries()) {
            // Another request can have read it in the meantime.
            let found = find(one)
            const fresh = stored[index]

            if (!found?.run && fresh) {
              share ??= startSharing()
              found = { version: fresh.version, ...share(fresh.run) }
              known.set(one.key, found)
            }

            if (!found?.run) {
              continue
            }

            bytes += found.bytes

            if (bytes > mostBytes && runs.length > 0) {
              known.set(one.key, { ...found, run: null })
              makeRoomFor(known)

              return runs
            }

            runs.push(found.run)
          }

          makeRoomFor(known)
        }

        // A list of fewer runs than before says nothing about the others.
        if (versions.length >= mostListed) {
          const listed = new Set(versions.map(({ key }) => key))
          mostListed = versions.length
          ;[...known.keys()].filter((key) => !listed.has(key)).forEach((key) => known.delete(key))
        }

        return runs
      }

      return { list, keep }
    }
  }
}

const measureProject = (project: ReadonlyMap<string, KnownRun>) =>
  sumBy([...project.values()], ({ run, bytes }) => (run ? bytes : 0))
