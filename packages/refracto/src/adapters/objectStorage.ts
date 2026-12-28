import type { BlobStore } from "../contracts/blobStore.ts"
import type { ObjectStore, ObjectVersion } from "../contracts/objectStore.ts"
import type { RunFilter, RunStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { StartedRun, StartedRunStore } from "../contracts/startedRun.ts"

const RUNS = "runs/"
const STARTED = "started/"

/**
 * Has an empty object for each run, by branch, except for runs of named stories. That finds a branch's newest run without
 * reading those of the others.
 */
const BRANCHES = "branches/"

/** The same by the number of the pull request. */
const PULL_REQUESTS = "pull-requests/"

/** Keeps a project's images in an object store. An image's name comes from its content. */
export function imagesIn(objects: Omit<ObjectStore, "list">): Required<BlobStore> {
  return {
    name: objects.name,
    ...filesIn(objects, (hash) => `images/${hash}.png`, "image/png"),
    previews: filesIn(objects, (hash) => `previews/${hash}.webp`, "image/webp")
  }
}

function filesIn(
  objects: Omit<ObjectStore, "list">,
  keyFor: (hash: string) => string,
  contentType: string
): Pick<BlobStore, "read" | "write"> {
  return {
    async read(hash, length) {
      return (await objects.read(keyFor(hash), length))?.bytes ?? null
    },
    async write(hash, bytes) {
      // Asking costs far less than writing, and most images are already there.
      if (!(await objects.has(keyFor(hash)))) {
        await objects.write(keyFor(hash), bytes, { contentType, isImmutable: true })
      }
    }
  }
}

export interface StoredRuns extends RunStore {
  started: StartedRunStore
  /**
   * Tells whether any of the newest runs has changed, without reading one. Before the first run has results, these are the
   * runs that have started. So without any, nobody has ever started one.
   */
  listVersions(this: void, limit: number): Promise<readonly ObjectVersion[]>
}

/**
 * Keeps a project's runs in an object store. Its baselines stay where they are, so a config adds the two together:
 * `records: { ...localFiles(), ...runsIn(objects) }`.
 */
export function runsIn(objects: ObjectStore): StoredRuns {
  const keyFor = (id: string) => RUNS + nameFor(id)
  const branchFolder = (branch: string) => `${BRANCHES}${encodeURIComponent(branch)}/`
  const pullRequestFolder = (number: number) => `${PULL_REQUESTS}${number}/`
  const parse = (bytes: Uint8Array): RunRecord => JSON.parse(new TextDecoder().decode(bytes))
  const format = (run: RunRecord) => new TextEncoder().encode(JSON.stringify(run))
  const contentType = "application/json"
  /** Runs that were read before. A list has each one's version, so only the ones that changed are read again. */
  const known = new Map<string, { version: string; run: RunRecord }>()

  async function readRun(key: string): Promise<RunRecord | null> {
    const stored = await objects.read(key)

    if (!stored) {
      return null
    }

    const run = parse(stored.bytes)
    known.set(key, { version: stored.version, run })

    return run
  }

  /** Finds older runs, or those of one branch or pull request. It doesn't remember them, because there is no end to them. */
  async function findRuns(limit: number, { before, branch, pullRequest }: RunFilter): Promise<RunRecord[]> {
    let folder = RUNS

    if (pullRequest !== undefined) {
      folder = pullRequestFolder(pullRequest)
    } else if (branch !== undefined) {
      folder = branchFolder(branch)
    }

    const found = await objects.list(folder, limit, before === undefined ? undefined : folder + nameFor(before))

    const runs = await Promise.all(
      found.map(async ({ key }) => {
        const stored = await objects.read(RUNS + key.slice(folder.length))

        return stored && parse(stored.bytes)
      })
    )

    return runs.filter((run) => run !== null)
  }

  async function listNewestRuns(limit: number): Promise<RunRecord[]> {
    const versions = await objects.list(RUNS, limit)

    const runs = await Promise.all(
      versions.map(async ({ key, version }) => {
        const earlier = known.get(key)

        return earlier?.version === version ? earlier.run : readRun(key)
      })
    )

    return runs.filter((run) => run !== null)
  }

  return {
    name: objects.name,
    async saveRun(run) {
      await objects.write(keyFor(run.id), format(run), { contentType })

      if (run.onlyStories) {
        return
      }

      const folders = [
        branchFolder(run.branch),
        ...(run.pullRequest ? [pullRequestFolder(run.pullRequest.number)] : [])
      ]

      await Promise.all(
        folders.map((folder) => objects.write(folder + nameFor(run.id), new Uint8Array(), { contentType }))
      )
    },
    async updateRun(id, change) {
      const key = keyFor(id)

      for (;;) {
        const stored = await objects.read(key)

        if (!stored) {
          throw new Error("This run doesn’t exist any more.")
        }

        const changed = await change(parse(stored.bytes))

        // If someone else saved the run in the meantime, the change starts again from what they saved.
        if (await objects.write(key, format(changed), { contentType, replaces: stored.version })) {
          return changed
        }
      }
    },
    async loadRun(id) {
      return id === undefined ? ((await listNewestRuns(1))[0] ?? null) : readRun(keyFor(id))
    },
    listRuns: async (limit, filter) => (filter ? findRuns(limit, filter) : listNewestRuns(limit)),
    async findNewestRun(branch) {
      const folder = branchFolder(branch)
      const [newest] = await objects.list(folder, 1)

      return newest ? readRun(RUNS + newest.key.slice(folder.length)) : null
    },
    async listVersions(limit) {
      const versions = await objects.list(RUNS, limit)

      return versions.length > 0 ? versions : objects.list(STARTED, limit)
    },
    started: startedRunsIn(objects)
  }
}

function startedRunsIn(objects: ObjectStore): StartedRunStore {
  async function read(key: string): Promise<StartedRun | null> {
    const stored = await objects.read(key)

    return stored && JSON.parse(new TextDecoder().decode(stored.bytes))
  }

  return {
    async save(run) {
      const content = new TextEncoder().encode(JSON.stringify(run))
      await objects.write(STARTED + nameFor(run.id), content, { contentType: "application/json" })
    },
    load: (id) => read(STARTED + nameFor(id)),
    async list(limit) {
      const runs = await Promise.all((await objects.list(STARTED, limit)).map(({ key }) => read(key)))

      return runs.filter((run) => run !== null)
    }
  }
}

/** Stores list names from A to Z, and an ID starts with its date. Turning the digits around puts the newest run first. */
function nameFor(id: string): string {
  return `${id.replaceAll(/\d/g, (digit) => String(9 - Number(digit)))}.json`
}
