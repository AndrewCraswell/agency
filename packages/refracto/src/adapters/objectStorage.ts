import type { BlobStore, ImageStore } from "../contracts/blobStore.ts"
import type { ObjectStore, ObjectVersion } from "../contracts/objectStore.ts"
import type { RunFilter, RunStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import type { StartedRun, StartedRunStore } from "../contracts/startedRun.ts"
import { hashBytes } from "../hash.ts"
import { isWebp, pictureType } from "../pngSize.ts"
import { joinRun, openSlices, takeSlice } from "../slicedRun.ts"
import { listImages } from "./projectObjects.ts"
import { openSavedRun, saveRunPages, type PageSizes, type SavedRun } from "./savedRun.ts"

/** A small file for each run. Its results are on pages, which runs share. */
export const RUNS = "run-records/"
export const STARTED = "started-runs/"

/**
 * Has an empty object for each run, by branch, except for runs of named stories. That finds a branch's newest run without
 * reading those of the others.
 */
const BRANCHES = "branch-runs/"

/** The same by the number of the pull request. */
const PULL_REQUESTS = "pull-request-runs/"

/** Keeps a project's images in an object store. An image's name comes from its content. */
export function imagesIn(objects: Omit<ObjectStore, "list"> & Partial<Pick<ObjectStore, "list">>): ImageStore {
  const { list } = objects

  async function inventory() {
    const hashes = list && (await listImages(list))

    if (!hashes) {
      return null
    }

    const known = new Set(hashes)

    return (hash: string) => known.has(hash)
  }

  // The key names the original capture. Its content type describes the stored representation.
  const keyFor = (hash: string) => `images/${hash}.png`

  const promote: NonNullable<BlobStore["promote"]> = async (hash, encode, source) => {
    const key = keyFor(hash)
    const stored = source ? null : await objects.read(key)
    const png = source ?? stored?.bytes

    if (!png || isWebp(png)) {
      return
    }

    const bytes = await encode(png)

    if (!stored || bytes !== png) {
      await objects.write(key, bytes, {
        contentType: pictureType(bytes),
        isImmutable: true,
        ...(stored && { replaces: stored.version })
      })
    }
  }

  return {
    name: objects.name,
    // Farm clients can only add original captures. Only a publisher with the bucket itself can replace one.
    ...(list && { promote, inventory }),
    ...filesIn(objects, keyFor, "image/png"),
    previews: filesIn(objects, (hash) => `previews/${hash}.webp`, "image/webp")
  }
}

function filesIn(
  objects: Omit<ObjectStore, "list">,
  keyFor: (hash: string) => string,
  contentType: string
): Required<Pick<BlobStore, "has" | "read" | "write">> {
  return {
    has: (hash) => objects.has(keyFor(hash)),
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
  /** Lists only the IDs. With a filter, that takes one request instead of one for each run. */
  listIds(this: void, limit: number, filter?: RunFilter): Promise<readonly string[]>
  /** Finds the files of these runs, in the same order. It leaves out the ones that don't exist. */
  findFiles(this: void, ids: readonly string[]): Promise<readonly RunFile[]>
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
export function runsIn(objects: ObjectStore, sizes?: PageSizes): StoredRuns {
  const keyFor = (id: string) => RUNS + nameFor(id)
  const contentType = "application/json"
  const parse = (bytes: Uint8Array): SavedRun => JSON.parse(new TextDecoder().decode(bytes))
  const format = (run: SavedRun) => new TextEncoder().encode(JSON.stringify(run))

  async function readSaved(name: string) {
    const stored = await objects.read(RUNS + name)

    return stored && { saved: parse(stored.bytes), version: stored.version }
  }

  /** Lists the names of runs. Those of one branch or pull request are in a folder of their own. */
  async function listNames(limit: number, { after, before, branch, pullRequest }: RunFilter = {}) {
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

  async function findVersions(names: readonly { name: string; version: string | null }[]): Promise<RunFile[]> {
    const found = await Promise.all(
      names.map(async ({ name, version }) => ({
        id: idIn(name),
        // The first byte is enough to learn the version.
        version: version ?? (await objects.read(RUNS + name, 1))?.version
      }))
    )

    return found.flatMap(({ id, version }) => (version === undefined ? [] : [{ id, version }]))
  }

  async function openRun(id?: string): Promise<SlicedRun | null> {
    const name = id === undefined ? (await listNames(1))[0]?.name : nameFor(id)
    const found = name === undefined ? null : await readSaved(name)

    return found && openSlices(openSavedRun(objects, found.saved).slices)
  }

  return {
    name: objects.name,
    openRun,
    async openRuns(limit, filter) {
      const names = await listNames(limit, filter)
      const found = await Promise.all(names.map(({ name }) => readSaved(name)))

      return found.flatMap((run) => (run ? [openSlices(openSavedRun(objects, run.saved, { mostKept: 0 }).slices)] : []))
    },
    async loadRun(id) {
      const run = await openRun(id)

      return run && joinRun(run)
    },
    async saveRun(run, slices) {
      const saved = await saveRunPages(objects, takeSlice(run, []), slices ?? [sortResults(run)], sizes)
      // Whoever finds the run has to find its pages.
      await objects.write(keyFor(run.id), format(saved), { contentType })

      if (run.onlyStories) {
        return
      }

      await Promise.all(runIndexes(run).map((key) => objects.write(key, new Uint8Array(), { contentType })))
    },
    async updateRun(id, change) {
      for (;;) {
        const found = await readSaved(nameFor(id))

        if (!found) {
          throw new Error("This run doesn’t exist any more.")
        }

        const { saveChange, slices } = openSavedRun(objects, found.saved)
        const changed = await saveChange(await change(openSlices(slices)))

        // If someone else saved the run in the meantime, the change starts again from what they saved.
        if (await objects.write(keyFor(id), format(changed), { contentType, replaces: found.version })) {
          return openSlices(openSavedRun(objects, changed).slices)
        }
      }
    },
    async listVersions(limit) {
      const versions = await objects.list(RUNS, limit)

      return versions.length > 0 ? versions : objects.list(STARTED, limit)
    },
    async listFiles(limit, filter) {
      return findVersions(await listNames(limit, filter))
    },
    listIds: async (limit, filter) => (await listNames(limit, filter)).map(({ name }) => idIn(name)),
    findFiles: (ids) => findVersions(ids.map((id) => ({ name: nameFor(id), version: null }))),
    async readFile(id) {
      const found = await readSaved(nameFor(id))

      return found && { run: openSlices(openSavedRun(objects, found.saved).slices), version: found.version }
    },
    started: startedRunsIn(objects)
  }
}

const sortResults = (run: RunRecord): RunRecord => ({
  ...run,
  results: run.results.toSorted((a, b) => (a.key < b.key ? -1 : 1))
})

/** A branch can have any name. Not every computer can have a folder that is called the same. */
const branchFolder = (branch: string) => `${BRANCHES}${hashBytes(branch)}/`
const pullRequestFolder = (number: number) => `${PULL_REQUESTS}${number}/`

export function runIndexes(run: Pick<RunRecord, "branch" | "id" | "pullRequest">) {
  const folders = [branchFolder(run.branch), ...(run.pullRequest ? [pullRequestFolder(run.pullRequest.number)] : [])]

  return folders.map((folder) => folder + nameFor(run.id))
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
    async listIds(limit, after) {
      const found = await objects.list(STARTED, limit)
      // The names of newer runs come first.
      const wanted = after === undefined ? found : found.filter(({ key }) => key < STARTED + nameFor(after))

      return wanted.map(({ key }) => idIn(key.slice(STARTED.length)))
    }
  }
}

/** Stores list names from A to Z, and an ID starts with its date. Turning the digits around puts the newest run first. */
export const nameFor = (id: string) => `${turnAround(id)}.json`

const idIn = (name: string) => turnAround(name.replace(/\.json$/, ""))

const turnAround = (text: string) => text.replaceAll(/\d/g, (digit) => String(9 - Number(digit)))
