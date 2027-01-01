import path from "node:path"
import { pathToFileURL } from "node:url"
import { lilconfig } from "lilconfig"
import { z } from "zod"
import { json } from "../adapters/json.ts"
import { junit } from "../adapters/junit.ts"
import { localFiles } from "../adapters/localFiles.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { localRunner } from "../adapters/localRunner.ts"
import type { RefractoConfig } from "../config.ts"
import { browserModes } from "../contracts/browserModes.ts"
import { browsers, type CaptureModes } from "../contracts/captureMode.ts"
import type { Stabilizer } from "../contracts/stabilizer.ts"
import { writeFunction } from "../engine/pageStabilizers.ts"
import { isBuiltIn, listStabilizers } from "../engine/stabilizers/list.ts"
import { captureFarm } from "./captureFarm.ts"
import { readPackageFile } from "./packageFile.ts"

type Optional = "buildScript" | "farm" | "storybooks" | "workers"

export type ResolvedConfig = Required<Omit<RefractoConfig, Optional | "browsers" | "modes">> &
  Pick<RefractoConfig, Optional> & {
    modes: CaptureModes
    /** Relative to the project, or null when it has none. */
    configFile: string | null
    onGithub?: boolean
  }

const adapter = <T extends { name: string }>() =>
  z.custom<T>((value) => value instanceof Object && "name" in value, "Expected an adapter object.")

export const viewportSchema = z.object({ width: z.int().positive(), height: z.int().positive() })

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

const browserList = z
  .array(z.enum(browsers))
  .min(1, "Choose at least one browser.")
  .refine((names) => new Set(names).size === names.length, "List each browser only once.")
  .optional()

const configSchema = z.strictObject({
  browsers: browserList,
  project: z.string().min(1).optional(),
  // In a config, an unknown setting is a typing mistake.
  modes: z
    .record(z.string(), modeSchema.extend({ browsers: browserList, viewport: viewportSchema.strict() }).strict())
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
  buildScript: z.string().min(1).optional(),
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
  const choice = process.env.REFRACTO_CAPTURE_ON
  const onGithub = choice === "github"
  const farm = choice ? await captureFarm(choice, config.farm, projectDir) : config.farm

  // Its machines keep the pictures in the farm, so a review would look for them in the wrong place.
  if (farm && config.blobs) {
    throw new Error(
      `${found?.filepath ?? "The config"} has a problem.\nA farm keeps the pictures itself. Leave out \`blobs\`.`
    )
  }

  return {
    configFile: found && path.relative(projectDir, found.filepath),
    project: config.project ?? (await readPackageFile(projectDir)).name ?? path.basename(projectDir),
    modes: browserModes(config.modes ?? { default: { viewport: { width: 1280, height: 800 } } }, config.browsers),
    accessibility: config.accessibility ?? true,
    workers: config.workers,
    storyTimeoutMs: config.storyTimeoutMs ?? 30_000,
    stabilizers: config.stabilizers ?? {},
    buildScript: config.buildScript,
    runner: config.runner ?? localRunner(),
    farm,
    ...(onGithub && { onGithub }),
    machines: config.machines ?? 200,
    targetMs: config.targetMs ?? 30_000,
    blobs: onGithub ? localFolder() : (config.blobs ?? farm?.images ?? localFolder()),
    records: config.records ?? localFiles(),
    storybooks: config.storybooks,
    reporters: config.reporters ?? [json(), junit()]
  }
}
