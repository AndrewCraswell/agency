import type { BlobStore } from "../contracts/blobStore.ts"
import type { ObjectStore, ObjectVersion } from "../contracts/objectStore.ts"
import type { RunFilter, RunStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import type { StartedRun, StartedRunStore } from "../contracts/startedRun.ts"
import { joinRun, openWhole, sliceRun } from "../slicedRun.ts"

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
  /** Lists saved runs without reading one, the newest first. */
  listFiles(this: void, limit: number, filter?: RunFilter): Promise<readonly RunFile[]>
  /** Opens a run together with the version of its file. */
  readFile(this: void, id: string): Promise<VersionedRun | null>
}

export interface RunFile {
  id: string
  /** Another one after each change. */
  version: string
}

interface VersionedRun {
  run: SlicedRun
  version: string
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

  /** Lists the names of runs. Those of one branch or pull request are in a folder of their own. */
  async function listNames(limit: number, { after, before, branch, pullRequest }: RunFilter) {
    let folder = RUNS

    if (pullRequest !== undefined) {
      folder = pullRequestFolder(pullRequest)
    } else if (branch !== undefined) {
      folder = branchFolder(branch)
    }

    const found = await objects.list(folder, limit, before === undefined ? undefined : folder + nameFor(before))
    // The names of newer runs come first.
    const wanted = after === undefined ? found : found.filter(({ key }) => key < folder + nameFor(after))

    return wanted.map(({ key, version }) => ({
      name: key.slice(folder.length),
      // In another folder, it isn't the version of the run.
      version: folder === RUNS ? version : null
    }))
  }

  /** Finds older runs, or those of one branch or pull request. It doesn't remember them, because there is no end to them. */
  async function findRuns(limit: number, filter: RunFilter): Promise<RunRecord[]> {
    const names = await listNames(limit, filter)

    const runs = await Promise.all(
      names.map(async ({ name }) => {
        const stored = await objects.read(RUNS + name)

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

  const reading: Pick<RunStore, "listRuns" | "loadRun"> = {
    async loadRun(id) {
      return id === undefined ? ((await listNewestRuns(1))[0] ?? null) : readRun(keyFor(id))
    },
    listRuns: async (limit, filter) => (filter ? findRuns(limit, filter) : listNewestRuns(limit))
  }

  return {
    name: objects.name,
    ...reading,
    ...openWhole(reading),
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

        const changed = await joinRun(await change(sliceRun(parse(stored.bytes))))

        // If someone else saved the run in the meantime, the change starts again from what they saved.
        if (await objects.write(key, format(changed), { contentType, replaces: stored.version })) {
          return sliceRun(changed)
        }
      }
    },
    async findNewestRun(branch) {
      const folder = branchFolder(branch)
      const [newest] = await objects.list(folder, 1)

      return newest ? readRun(RUNS + newest.key.slice(folder.length)) : null
    },
    async listVersions(limit) {
      const versions = await objects.list(RUNS, limit)

      return versions.length > 0 ? versions : objects.list(STARTED, limit)
    },
    async listFiles(limit, filter = {}) {
      const names = await listNames(limit, filter)

      const found = await Promise.all(
        names.map(async ({ name, version }) => ({
          id: idIn(name),
          // The first byte is enough to learn the version.
          version: version ?? (await objects.read(RUNS + name, 1))?.version
        }))
      )

      return found.flatMap(({ id, version }) => (version === undefined ? [] : [{ id, version }]))
    },
    async readFile(id) {
      const stored = await objects.read(keyFor(id))

      return stored && { run: sliceRun(parse(stored.bytes)), version: stored.version }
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
    async list(limit, after) {
      const found = await objects.list(STARTED, limit)
      // The names of newer runs come first.
      const wanted = after === undefined ? found : found.filter(({ key }) => key < STARTED + nameFor(after))
      const runs = await Promise.all(wanted.map(({ key }) => read(key)))

      return runs.filter((run) => run !== null)
    }
  }
}

/** Stores list names from A to Z, and an ID starts with its date. Turning the digits around puts the newest run first. */
const nameFor = (id: string) => `${turnAround(id)}.json`

const idIn = (name: string) => turnAround(name.replace(/\.json$/, ""))

const turnAround = (text: string) => text.replaceAll(/\d/g, (digit) => String(9 - Number(digit)))
