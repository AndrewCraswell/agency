import { z } from "zod"
import { baselineEntrySchema, environmentSchema, failureReasonSchema } from "../adapters/manifests.ts"
import { REQUEST_HEADERS } from "../engine/externalFiles.ts"
import type { FinishedPart } from "../engine/runParts.ts"
import type { SavedCaptures } from "../engine/storySelection.ts"
import { modesSchema } from "./config.ts"

/** The name of an image. It becomes part of a file path. */
const image = z.string().regex(/^[\da-f]{64}$/, "Expected the name of an image.")

/** A name that the app looks things up by. Every object already has a few, such as `constructor`. */
const name = z.string().refine((value) => !(value in {}), "This name is reserved.")

const box = z.tuple([z.number(), z.number(), z.number(), z.number()])

const environment = environmentSchema.strict().extend({
  id: z.string().regex(/^[\w.-]+$/, "Expected letters, numbers, dots, dashes, and underscores.")
})

const comparison = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("same") }),
  z.strictObject({
    status: z.literal("different"),
    differentPixels: z.number(),
    totalPixels: z.number(),
    sizeChanged: z.boolean(),
    areas: z.array(box),
    diffImage: image
  }),
  z.strictObject({ status: z.literal("unavailable") })
])

const visual = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("unchanged"), image, unstable: z.boolean() }),
  z.strictObject({
    status: z.literal("changed"),
    image,
    baseline: image,
    comparison,
    unstable: z.boolean(),
    unstableInRun: z.string().optional()
  }),
  z.strictObject({
    status: z.literal("new"),
    image,
    previous: z.strictObject({ environment, image, comparison }).nullable(),
    unstable: z.boolean().optional()
  })
])

const violation = z.strictObject({
  rule: name,
  impact: z.string(),
  help: z.string(),
  helpUrl: z.string().regex(/^(?:https?:\/\/|$)/, "Expected a web address."),
  tags: z.array(z.string()),
  elements: z.array(
    z.strictObject({
      target: z.string(),
      html: z.string(),
      message: z.string(),
      box: box.nullable(),
      contrast: z
        .strictObject({ ratio: z.number(), required: z.string(), foreground: z.string(), background: z.string() })
        .nullable()
    })
  ),
  isNew: z.boolean()
})

const finishedCheck = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("checked"),
    reused: z.boolean(),
    strict: z.boolean(),
    violations: z.array(violation)
  }),
  z.strictObject({ status: z.literal("off") })
])

const accessibility = z.discriminatedUnion("status", [
  finishedCheck,
  z.strictObject({ status: z.literal("failed"), message: z.string() })
])

const outcome = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("captured"), visual, accessibility, content: box.nullable() }),
  z.strictObject({
    status: z.literal("failed"),
    reason: failureReasonSchema,
    message: z.string(),
    image: image.nullable(),
    content: box.nullable(),
    isKnown: z.boolean().optional()
  }),
  z.strictObject({ status: z.literal("removed") })
])

const result = z
  .strictObject({
    key: z.string(),
    storyId: name,
    title: z.string(),
    name: z.string(),
    mode: name,
    file: z.string().nullable(),
    hasTest: z.boolean(),
    durationMs: z.number(),
    unchangedSince: z.string().optional(),
    baseline: baselineEntrySchema.strict().extend({ image: image.nullable() }).nullable(),
    acceptedViolations: z.record(z.string(), z.number()),
    isFlaky: z.boolean().optional(),
    outcome,
    decisions: z.strictObject({ image: z.null(), violations: z.null() })
  })
  .refine(({ key, storyId, mode }) => key === `${storyId}/${mode}`, "The key belongs to another story.")

const externalAnswer = z.strictObject({
  url: z.url({ protocol: /^https?$/ }),
  request: z.partialRecord(z.enum(REQUEST_HEADERS), z.string()),
  hash: z.string()
})

/** Checks what a run left for later ones. */
export const savedCapturesSchema: z.ZodType<SavedCaptures> = z.strictObject({
  commit: z.string(),
  settings: z.string(),
  environment,
  rendererId: z.string(),
  shared: z.string(),
  requestedFiles: z.record(z.string(), z.string().nullable()),
  externalAnswers: z.record(z.string(), externalAnswer),
  stories: z.record(
    z.string(),
    z.strictObject({
      fingerprint: z.string(),
      image,
      externalAnswers: z.array(z.string()),
      content: box.nullable(),
      accessibility: finishedCheck
    })
  )
})

/**
 * Checks everything in a part of a run, because it can come from someone else's fork, and one bad value could keep the
 * dashboard from showing any run. A part can't hold approvals, links that run code, or anything that isn't listed here.
 */
export const partSchema: z.ZodType<FinishedPart> = z.strictObject({
  part: z.strictObject({ index: z.int().positive(), count: z.int().positive() }),
  plannedKeys: z.array(z.string()),
  run: z.strictObject({
    formatVersion: z.literal(1),
    id: z.string(),
    project: z.string(),
    branch: z.string(),
    commit: z.string(),
    title: z.string().nullable(),
    author: z.strictObject({ name: z.string(), email: z.string() }).nullable(),
    startedAt: z.iso.datetime(),
    captureMs: z.number(),
    workers: z.number(),
    environment,
    modes: modesSchema,
    externalHosts: z.array(z.string()),
    unreachableHosts: z.array(z.string()),
    results: z.array(result),
    review: z.null()
  }),
  captures: savedCapturesSchema.nullable()
})
