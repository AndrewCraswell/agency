import type { BlobStore } from "../contracts/blobStore.ts"
import type { ObjectStore } from "../contracts/objectStore.ts"
import type { RunStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { StartedRun, StartedRunStore } from "../contracts/startedRun.ts"

/** Where everything is that belongs to one project alone. */
export function projectFolder(project: string): string {
  return `projects/${project.replaceAll(/[^\w.-]+/g, "-")}`
}

/** Keeps images in an object store. Projects share them, because an image's name comes from its content. */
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

/**
 * Keeps one project's runs in an object store. Its baselines stay where they are, so a config adds the two together:
 * `records: { ...localFiles(), ...runsIn(objects, "shop") }`.
 */
export function runsIn(objects: ObjectStore, project: string): RunStore & { started: StartedRunStore } {
  const folder = `${projectFolder(project)}/runs/`
  const keyFor = (id: string) => `${folder}${nameFor(id)}`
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

  async function listRuns(limit: number): Promise<RunRecord[]> {
    const versions = await objects.list(folder, limit)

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
      return id === undefined ? ((await listRuns(1))[0] ?? null) : readRun(keyFor(id))
    },
    listRuns,
    started: startedRunsIn(objects, project)
  }
}

function startedRunsIn(objects: ObjectStore, project: string): StartedRunStore {
  const folder = `${projectFolder(project)}/started/`

  async function read(key: string): Promise<StartedRun | null> {
    const stored = await objects.read(key)

    return stored && JSON.parse(new TextDecoder().decode(stored.bytes))
  }

  return {
    async save(run) {
      const content = new TextEncoder().encode(JSON.stringify(run))
      await objects.write(folder + nameFor(run.id), content, { contentType: "application/json" })
    },
    load: (id) => read(folder + nameFor(id)),
    async list(limit) {
      const runs = await Promise.all((await objects.list(folder, limit)).map(({ key }) => read(key)))

      return runs.filter((run) => run !== null)
    }
  }
}

/** Stores list names from A to Z, and an ID starts with its date. Turning the digits around puts the newest run first. */
function nameFor(id: string): string {
  return `${id.replaceAll(/\d/g, (digit) => String(9 - Number(digit)))}.json`
}
