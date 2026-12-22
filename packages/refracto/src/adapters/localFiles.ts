import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import type { BaselineEntry, BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { isMissing, writeFileSafely } from "./files.ts"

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
    z.object({ image: z.string().nullable(), violations: z.record(z.string(), z.number()) })
  )
})

/**
 * Keeps one project's baselines and runs in folders on this machine. It ignores the branch and commit, because the
 * baselines are committed to git.
 */
export function localFiles(directories: { baselines?: string; runs?: string } = {}): RecordStore {
  const { baselines = ".refracto/baselines", runs = ".refracto/runs" } = directories
  const manifestFile = (environmentId: string) => path.join(baselines, `${environmentId}.json`)
  const runFile = (id: string) => path.join(runs, id, "run.json")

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
    async saveRun(run) {
      await writeFileSafely(runFile(run.id), `${JSON.stringify(run, null, 2)}\n`)
    },
    async loadRun(id) {
      const latest = id ?? (await listFolder(runs)).toSorted().at(-1)
      const content = latest ? await readOptional(runFile(latest)) : null

      return content === null ? null : (JSON.parse(content) as RunRecord)
    },
    loadBaselines: ({ environment }) => readManifest(manifestFile(environment.id)),
    async findPreviousBaselines({ environment }) {
      const manifests = await readManifests()

      return (
        manifests
          .filter(
            (manifest) =>
              manifest.environment.id !== environment.id &&
              manifest.environment.os === environment.os &&
              manifest.environment.browser === environment.browser
          )
          .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
          .at(-1) ?? null
      )
    },
    async updateBaselines(scope, changes) {
      if (changes.length === 0) {
        return
      }

      const file = manifestFile(scope.environment.id)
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

function formatEntry({ image, violations }: BaselineEntry): string {
  const rules = Object.keys(violations).toSorted()

  return JSON.stringify({ image, violations: Object.fromEntries(rules.map((rule) => [rule, violations[rule]])) })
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
