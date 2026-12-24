import { readFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { lilconfig } from "lilconfig"
import { z } from "zod"
import { json } from "../adapters/json.ts"
import { junit } from "../adapters/junit.ts"
import { localFiles } from "../adapters/localFiles.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { localRunner } from "../adapters/localRunner.ts"
import { pnpm } from "../adapters/pnpm.ts"
import { vite } from "../adapters/vite.ts"
import type { RefractoConfig } from "../config.ts"

export type ResolvedConfig = Required<Omit<RefractoConfig, "storybooks" | "workers">> &
  Pick<RefractoConfig, "storybooks" | "workers"> & {
    /** Relative to the project, or null when it has none. */
    configFile: string | null
  }

const adapter = <T extends { name: string }>() =>
  z.custom<T>((value) => typeof value === "object" && value !== null && "name" in value, "Expected an adapter object.")

const viewportSchema = z.object({ width: z.int().positive(), height: z.int().positive() })
const modeSchema = z.object({
  viewport: viewportSchema,
  colorScheme: z.enum(["light", "dark"]).optional(),
  globals: z.record(z.string(), z.string()).optional(),
  accessibility: z.boolean().optional()
})

/** The modes in the results of a run. Drops settings that only another version of Refracto knows. */
export const modesSchema = z.record(z.string(), modeSchema)

const configSchema = z.strictObject({
  project: z.string().min(1).optional(),
  // In a config, an unknown setting is a typing mistake.
  modes: z
    .record(z.string(), modeSchema.extend({ viewport: viewportSchema.strict() }).strict())
    .refine(
      (modes) => Object.keys(modes).every((name) => /^[\w-]+$/.test(name)),
      "Use only letters, numbers, dashes, and underscores in a mode name."
    )
    .refine((modes) => Object.keys(modes).length > 0, "Add at least one mode, or leave `modes` out.")
    .optional(),
  accessibility: z.boolean().optional(),
  workers: z.int().positive().optional(),
  storyTimeoutMs: z.int().positive().optional(),
  builder: adapter<NonNullable<RefractoConfig["builder"]>>().optional(),
  packageManager: adapter<NonNullable<RefractoConfig["packageManager"]>>().optional(),
  runner: adapter<NonNullable<RefractoConfig["runner"]>>().optional(),
  blobs: adapter<NonNullable<RefractoConfig["blobs"]>>().optional(),
  records: adapter<NonNullable<RefractoConfig["records"]>>().optional(),
  storybooks: adapter<NonNullable<RefractoConfig["storybooks"]>>().optional(),
  reporters: z.array(adapter<NonNullable<RefractoConfig["reporters"]>[number]>()).optional()
})

/** Loads the project's `refracto.config` file, if it has one, and fills in the defaults. */
export async function loadConfig(projectDir: string): Promise<ResolvedConfig> {
  const importFile = async (file: string): Promise<unknown> => {
    const loaded = (await import(pathToFileURL(file).href)) as { default?: unknown }

    return loaded.default
  }
  const found = await lilconfig("refracto", {
    loaders: { ".js": importFile, ".mjs": importFile, ".ts": importFile, ".mts": importFile },
    searchPlaces: ["refracto.config.ts", "refracto.config.mts", "refracto.config.js", "refracto.config.mjs"],
    stopDir: projectDir
  }).search(projectDir)
  const parsed = configSchema.safeParse(found?.config ?? {})

  if (!parsed.success) {
    throw new Error(`${found?.filepath ?? "The config"} has a problem.\n${z.prettifyError(parsed.error)}`)
  }

  const config = parsed.data

  return {
    configFile: found && path.relative(projectDir, found.filepath),
    project: config.project ?? (await readPackageName(projectDir)),
    modes: config.modes ?? { default: { viewport: { width: 1280, height: 800 } } },
    accessibility: config.accessibility ?? true,
    workers: config.workers,
    storyTimeoutMs: config.storyTimeoutMs ?? 30_000,
    builder: config.builder ?? vite(),
    packageManager: config.packageManager ?? pnpm(),
    runner: config.runner ?? localRunner(),
    blobs: config.blobs ?? localFolder(),
    records: config.records ?? localFiles(),
    storybooks: config.storybooks,
    reporters: config.reporters ?? [json(), junit()]
  }
}

async function readPackageName(projectDir: string): Promise<string> {
  const file = path.join(projectDir, "package.json")
  const content = await readFile(file, "utf8").catch(() => null)
  const name = content === null ? null : (JSON.parse(content) as { name?: string }).name

  return name ?? path.basename(projectDir)
}
