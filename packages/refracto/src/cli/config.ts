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
import type { Stabilizer } from "../contracts/stabilizer.ts"
import { writeFunction } from "../engine/pageStabilizers.ts"
import { isBuiltIn, listStabilizers } from "../engine/stabilizers/list.ts"

export type ResolvedConfig = Required<Omit<RefractoConfig, "farm" | "storybooks" | "workers">> &
  Pick<RefractoConfig, "farm" | "storybooks" | "workers"> & {
    /** Relative to the project, or null when it has none. */
    configFile: string | null
  }

const adapter = <T extends { name: string }>() =>
  z.custom<T>((value) => value instanceof Object && "name" in value, "Expected an adapter object.")

const viewportSchema = z.object({ width: z.int().positive(), height: z.int().positive() })

const modeSchema = z.object({
  viewport: viewportSchema,
  colorScheme: z.enum(["light", "dark"]).optional(),
  globals: z.record(z.string(), z.string()).optional(),
  accessibility: z.boolean().optional()
})

/** The modes in the results of a run. Drops settings that only another version of Refracto knows. */
export const modesSchema = z.record(z.string(), modeSchema)

const moment = <Name extends keyof Stabilizer>() =>
  z
    .custom<NonNullable<Stabilizer[Name]>>(
      (value) => value instanceof Function && writeFunction(value) !== null,
      // Without `abort: false`, the union below replaces this message with "Invalid input".
      { message: "Expected a function that the browser can run on its own.", abort: false }
    )
    .optional()

const stabilizerSchema = z.strictObject({
  beforePage: moment<"beforePage">(),
  whenFinished: moment<"whenFinished">(),
  beforePicture: moment<"beforePicture">(),
  isStill: moment<"isStill">(),
  whenChanged: moment<"whenChanged">(),
  beforeAccessibilityCheck: moment<"beforeAccessibilityCheck">()
})

const stabilizersSchema = z.record(z.string(), z.union([z.literal(false), stabilizerSchema])).check((context) => {
  for (const [name, setting] of Object.entries(context.value)) {
    const problem = findNameProblem(name, setting === false)

    if (problem) {
      context.issues.push({ code: "custom", input: setting, path: [name], message: problem })
    }
  }
})

function findNameProblem(name: string, isOff: boolean): string | null {
  if (isOff && !isBuiltIn(name)) {
    return `Refracto has no stabilizer named "${name}" to turn off. It has ${Object.keys(listStabilizers()).join(", ")}.`
  }

  return !isOff && isBuiltIn(name)
    ? `Refracto has a stabilizer named "${name}" already. Give yours another name. To turn off Refracto's, use \`false\`.`
    : null
}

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
  stabilizers: stabilizersSchema.optional(),
  builder: adapter<NonNullable<RefractoConfig["builder"]>>().optional(),
  packageManager: adapter<NonNullable<RefractoConfig["packageManager"]>>().optional(),
  runner: adapter<NonNullable<RefractoConfig["runner"]>>().optional(),
  farm: adapter<NonNullable<RefractoConfig["farm"]>>().optional(),
  machines: z.int().positive().optional(),
  targetMs: z.number().positive().optional(),
  blobs: adapter<NonNullable<RefractoConfig["blobs"]>>().optional(),
  records: adapter<NonNullable<RefractoConfig["records"]>>().optional(),
  storybooks: adapter<NonNullable<RefractoConfig["storybooks"]>>().optional(),
  reporters: z.array(adapter<NonNullable<RefractoConfig["reporters"]>[number]>()).optional()
})

/** Loads the project's `refracto.config` file, if it has one, and fills in the defaults. */
export async function loadConfig(projectDir: string): Promise<ResolvedConfig> {
  const importFile = async (file: string) => {
    const loaded: { default?: z.input<typeof configSchema> } = await import(pathToFileURL(file).href)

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

  // Its machines keep the pictures in the farm, so a review would look for them in the wrong place.
  if (config.farm && config.blobs) {
    throw new Error(
      `${found?.filepath ?? "The config"} has a problem.\nA farm keeps the pictures itself. Leave out \`blobs\`.`
    )
  }

  return {
    configFile: found && path.relative(projectDir, found.filepath),
    project: config.project ?? (await readPackageName(projectDir)),
    modes: config.modes ?? { default: { viewport: { width: 1280, height: 800 } } },
    accessibility: config.accessibility ?? true,
    workers: config.workers,
    storyTimeoutMs: config.storyTimeoutMs ?? 30_000,
    stabilizers: config.stabilizers ?? {},
    builder: config.builder ?? vite(),
    packageManager: config.packageManager ?? pnpm(),
    runner: config.runner ?? localRunner(),
    farm: config.farm,
    machines: config.machines ?? 200,
    targetMs: config.targetMs ?? 30_000,
    blobs: config.blobs ?? config.farm?.images ?? localFolder(),
    records: config.records ?? localFiles(),
    storybooks: config.storybooks,
    reporters: config.reporters ?? [json(), junit()]
  }
}

async function readPackageName(projectDir: string): Promise<string> {
  const file = path.join(projectDir, "package.json")
  const content = await readFile(file, "utf8").catch(() => null)
  const name = content === null ? null : z.object({ name: z.string().optional() }).parse(JSON.parse(content)).name

  return name ?? path.basename(projectDir)
}
