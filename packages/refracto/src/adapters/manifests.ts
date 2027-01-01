import { z } from "zod"
import type { BaselineChange, BaselineEntry, BaselineManifest, CaptureEnvironment } from "../contracts/baselines.ts"
import { browserNames } from "../contracts/captureRunner.ts"

const browserEnvironment = z.object({
  id: z
    .string()
    .regex(/^[\w.-]+$/)
    .refine((id) => id !== "." && id !== ".."),
  os: z.enum(["windows", "linux", "macos"]),
  browser: z.enum(browserNames),
  browserVersion: z.string()
})

export const environmentSchema = browserEnvironment.extend({
  browsers: z.array(browserEnvironment).min(2).max(browserNames.length).optional()
})

export const rendererManifest = z.object({
  digest: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  rendererId: z
    .string()
    .min(1)
    .refine((value) => value !== "unknown"),
  environment: environmentSchema
})

export const failureReasonSchema = z.enum(["missing", "render", "play", "timeout", "browser"])

export const baselineEntrySchema = z.object({
  image: z.string().nullable(),
  ignored: z
    .object({ areas: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])), image: z.string() })
    .optional(),
  violations: z.record(z.string(), z.number()),
  failure: z.object({ reason: failureReasonSchema, message: z.string() }).optional(),
  flaky: z.literal(true).optional()
})

const manifestSchema = z.object({
  environment: environmentSchema,
  createdAt: z.string(),
  entries: z.record(z.string(), baselineEntrySchema)
})

/** Reads a file of baselines. `source` says where it is, for the person who has to repair it. */
export function parseManifest(content: string, source: string): BaselineManifest {
  try {
    return manifestSchema.parse(JSON.parse(content))
  } catch (error) {
    throw new Error(`Refracto can't read the baselines in ${source}. Check the file for merge conflicts.`, {
      cause: error
    })
  }
}

/** Applies every change or none. Throws if an entry no longer matches the change's `from`. */
export function changeManifest(
  current: BaselineManifest | null,
  environment: CaptureEnvironment,
  changes: readonly BaselineChange[]
): BaselineManifest {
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

  return {
    environment,
    createdAt: current?.createdAt ?? new Date().toISOString(),
    entries: Object.fromEntries(entries)
  }
}

/** Picks the baselines from other environments with the same operating system and browser, newest first. */
export function pickPreviousManifests(
  manifests: readonly BaselineManifest[],
  current: CaptureEnvironment
): BaselineManifest[] {
  const active = current.browsers ?? [current]

  return manifests
    .filter(({ environment }) =>
      active.some(
        ({ id, os, browser }) => environment.id !== id && environment.os === os && environment.browser === browser
      )
    )
    .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

/** Puts each entry on a line of its own in a fixed order, so git can merge approvals from different branches. */
export function formatManifest({ entries, ...details }: BaselineManifest): string {
  const header = JSON.stringify(details, null, 2).slice(0, -2)

  const lines = Object.keys(entries)
    .toSorted()
    .map((key) => `    ${JSON.stringify(key)}: ${formatEntry(entries[key]!)}`)

  return `${header},\n  "entries": {\n${lines.join(",\n")}\n  }\n}\n`
}

function formatEntry({ image, ignored, violations, failure, flaky }: BaselineEntry): string {
  const rules = Object.keys(violations).toSorted()

  return JSON.stringify({
    image,
    ignored: ignored && { areas: ignored.areas, image: ignored.image },
    violations: Object.fromEntries(rules.map((rule) => [rule, violations[rule]])),
    failure: failure && { reason: failure.reason, message: failure.message },
    flaky
  })
}

function isSameEntry(a: BaselineEntry | null, b: BaselineEntry | null): boolean {
  return a === null || b === null ? a === b : formatEntry(a) === formatEntry(b)
}
