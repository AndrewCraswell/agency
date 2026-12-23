import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import type { BaselineEntry, BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { fileExists, isMissing, withFileLock, writeFileSafely } from "./files.ts"

const manifestSchema = z.object({
  environment: z.object({
    id: z.string(),
    os: z.enum(["windows", "linux", "macos"]),
    browser: z.enum(["chromium"]),
    browserVersion: z.string()
  }),
  createdAt: z.string(),
  entries: z.record(
    z.string(),
    z.object({
      image: z.string().nullable(),
      violations: z.record(z.string(), z.number()),
      failure: z
        .object({ reason: z.enum(["missing", "render", "play", "timeout", "browser"]), message: z.string() })
        .optional()
    })
  )
})

/**
 * Keeps one project's baselines and runs in folders on this machine. It ignores the branch and commit, because the
 * baselines are committed to git. Whoever saves an approval checks first that the run's branch is the one checked out.
 */
export function localFiles(directories: { baselines?: string; runs?: string } = {}): RecordStore {
  const { baselines = ".refracto/baselines", runs = ".refracto/runs" } = directories
  const manifestFile = (environmentId: string) => path.join(baselines, `${environmentId}.json`)
  const runFile = (id: string) => path.join(runs, id, "run.json")
  /** Runs that were read before, because a list of large runs takes seconds to read from disk. */
  const known = new Map<string, { changedAt: number; run: RunRecord }>()

  async function readRun(id: string): Promise<RunRecord | null> {
    const file = runFile(id)
    const changedAt = await stat(file).then(
      ({ mtimeMs }) => mtimeMs,
      () => null
    )
    const earlier = known.get(id)

    if (earlier && earlier.changedAt === changedAt) {
      return earlier.run
    }

    const content = changedAt === null ? null : await readOptional(file)

    if (changedAt === null || content === null) {
      return null
    }

    const run = JSON.parse(content) as RunRecord
    known.set(id, { changedAt, run })

    return run
  }

  async function writeRun(run: RunRecord): Promise<void> {
    await writeFileSafely(runFile(run.id), `${JSON.stringify(run, null, 2)}\n`)
    known.delete(run.id)
  }

  const listRunIds = async () => (await listFolder(runs)).toSorted().toReversed()

  async function readManifest(file: string): Promise<BaselineManifest | null> {
    const content = await readOptional(file)

    if (content === null) {
      return null
    }

    try {
      return manifestSchema.parse(JSON.parse(content))
    } catch (error) {
      throw new Error(`Refracto can't read the baselines in ${file}. Check the file for merge conflicts.`, {
        cause: error
      })
    }
  }

  async function readManifests(): Promise<BaselineManifest[]> {
    const files = await listFolder(baselines)
    const manifests = await Promise.all(
      files.filter((file) => file.endsWith(".json")).map((file) => readManifest(path.join(baselines, file)))
    )

    return manifests.filter((manifest) => manifest !== null)
  }

  return {
    name: "local files",
    saveRun: writeRun,
    async updateRun(id, change) {
      const file = runFile(id)

      // A lock would create the run's folder.
      if (!(await fileExists(file))) {
        throw new Error("This run isn’t on this computer any more.")
      }

      return withFileLock(file, async () => {
        const changed = await change(JSON.parse(await readFile(file, "utf8")) as RunRecord)
        await writeRun(changed)

        return changed
      })
    },
    async loadRun(id) {
      const latest = id ?? (await listRunIds())[0]

      return latest ? readRun(latest) : null
    },
    async listRuns(limit) {
      const found = await Promise.all((await listRunIds()).slice(0, limit).map(readRun))

      return found.filter((run) => run !== null)
    },
    loadBaselines: ({ environment }) => readManifest(manifestFile(environment.id)),
    async findPreviousBaselines({ environment }) {
      const manifests = await readManifests()

      return manifests
        .filter(
          (manifest) =>
            manifest.environment.id !== environment.id &&
            manifest.environment.os === environment.os &&
            manifest.environment.browser === environment.browser
        )
        .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    },
    async updateBaselines(scope, changes) {
      if (changes.length === 0) {
        return
      }

      const file = manifestFile(scope.environment.id)

      await withFileLock(file, async () => {
        const current = await readManifest(file)
        const entries = new Map(Object.entries(current?.entries ?? {}))

        for (const { key, from, to } of changes) {
          if (!isSameEntry(entries.get(key) ?? null, from)) {
            throw new Error(`The baseline for ${key} has changed since this run. Run Refracto again, then review.`)
          }

          if (to) {
            entries.set(key, to)
          } else {
            entries.delete(key)
          }
        }

        await writeFileSafely(
          file,
          formatManifest({
            environment: scope.environment,
            createdAt: current?.createdAt ?? new Date().toISOString(),
            entries: Object.fromEntries(entries)
          })
        )
      })
    }
  }
}

/** Puts each entry on a line of its own in a fixed order, so git can merge approvals from different branches. */
function formatManifest({ entries, ...details }: BaselineManifest): string {
  const header = JSON.stringify(details, null, 2).slice(0, -2)
  const lines = Object.keys(entries)
    .toSorted()
    .map((key) => `    ${JSON.stringify(key)}: ${formatEntry(entries[key]!)}`)

  return `${header},\n  "entries": {\n${lines.join(",\n")}\n  }\n}\n`
}

function formatEntry({ image, violations, failure }: BaselineEntry): string {
  const rules = Object.keys(violations).toSorted()

  return JSON.stringify({
    image,
    violations: Object.fromEntries(rules.map((rule) => [rule, violations[rule]])),
    failure: failure && { reason: failure.reason, message: failure.message }
  })
}

function isSameEntry(a: BaselineEntry | null, b: BaselineEntry | null): boolean {
  return a === null || b === null ? a === b : formatEntry(a) === formatEntry(b)
}

async function readOptional(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8")
  } catch (error) {
    if (isMissing(error)) {
      return null
    }

    throw error
  }
}

async function listFolder(directory: string): Promise<string[]> {
  try {
    return await readdir(directory)
  } catch (error) {
    if (isMissing(error)) {
      return []
    }

    throw error
  }
}
