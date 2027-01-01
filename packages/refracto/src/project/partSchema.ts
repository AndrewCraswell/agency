import { z } from "zod"
import { baselineEntrySchema, environmentSchema, failureReasonSchema } from "../adapters/manifests.ts"
import { captureKey } from "../contracts/captureMode.ts"
import { TEST_LIMITS } from "../contracts/testRecord.ts"
import { REQUEST_HEADERS } from "../engine/externalFiles.ts"
import { MOST_IGNORED_AREAS } from "../engine/ignoredAreas.ts"
import type { FinishedPart } from "../engine/runParts.ts"
import { EARLIER_CAPTURES, type CaptureFile } from "../engine/storySelection.ts"
import { modesSchema, viewportSchema } from "./config.ts"

/** The name of an image. It becomes part of a file path. */
const image = z.string().regex(/^[\da-f]{64}$/, "Expected the name of an image.")

/** A name that the app looks things up by. Every object already has a few, such as `constructor`. */
const name = z.string().refine((value) => !(value in {}), "This name is reserved.")

/** Only a person can approve something, so a part with an approval is refused instead of losing it. */
const approval = z.never("A part can't hold approvals.").optional()

const box = z.tuple([z.number(), z.number(), z.number(), z.number()])

/** Refracto finds these itself, on images that are never this large. */
const pixels = z.int().nonnegative().max(1_000_000)
const ignored = z.object({ areas: z.array(z.tuple([pixels, pixels, pixels, pixels])).max(MOST_IGNORED_AREAS), image })

const environment = environmentSchema.extend({
  id: z.string().regex(/^[\w.-]+$/, "Expected letters, numbers, dots, dashes, and underscores.")
})

const comparison = z.discriminatedUnion("status", [
  z.object({ status: z.literal("same") }),
  z.object({
    status: z.literal("different"),
    differentPixels: z.number(),
    totalPixels: z.number(),
    sizeChanged: z.boolean(),
    areas: z.array(box),
    ignoredAreas: z.array(z.tuple([pixels, pixels, pixels, pixels])).optional()
  }),
  z.object({ status: z.literal("unavailable") })
])

const pending = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("changed"),
    image,
    baseline: image,
    comparison,
    unstable: z.boolean(),
    unstableInRun: z.string().optional()
  }),
  z.object({
    status: z.literal("new"),
    image,
    previous: z.object({ environment, image, ignored: ignored.optional(), comparison }).nullable(),
    unstable: z.boolean().optional()
  })
])

const visual = z.discriminatedUnion("status", [
  pending,
  z.object({ status: z.literal("unchanged"), image, unstable: z.boolean() })
])

const violation = z.object({
  rule: name,
  impact: z.string(),
  help: z.string(),
  helpUrl: z.string().regex(/^(?:https?:\/\/|$)/, "Expected a web address."),
  tags: z.array(z.string()),
  elements: z.array(
    z.object({
      target: z.string(),
      html: z.string(),
      message: z.string(),
      box: box.nullable(),
      contrast: z
        .object({ ratio: z.number(), required: z.string(), foreground: z.string(), background: z.string() })
        .nullable()
    })
  ),
  isNew: z.boolean()
})

/** More rules than axe has, and longer texts than it writes, only come from someone who wants to fill the storage. */
const mostRules = 300
const ruleName = name.max(100)
const hasFewRules = <Rule>(rules: Readonly<Record<string, Rule>>) => Object.keys(rules).length <= mostRules

const passes = z.record(ruleName, z.int().positive()).refine(hasFewRules, "There are too many rules.")

const passedRules = z
  .record(ruleName, z.object({ help: z.string().max(300), tags: z.array(z.string().max(50)).max(30) }))
  .refine(hasFewRules, "There are too many rules.")

const duration = z.int().nonnegative()
const testValue = z.string().max(TEST_LIMITS.value).nullable()

const test = z.object({
  durationMs: duration,
  renderMs: duration.nullable(),
  steps: z
    .array(
      z.object({
        name: z.string().max(TEST_LIMITS.name),
        depth: z.int().positive().max(TEST_LIMITS.depth).optional(),
        status: z.enum(["passed", "failed", "skipped"]),
        durationMs: duration.nullable()
      })
    )
    .max(TEST_LIMITS.steps),
  leftOut: z.int().positive().optional(),
  isUnfinished: z.literal(true).optional(),
  failure: z
    .object({
      error: z.string().max(TEST_LIMITS.name),
      expected: testValue,
      received: testValue,
      stack: z.array(z.string().max(TEST_LIMITS.stackLine)).max(TEST_LIMITS.stackLines),
      line: z.int().positive().nullable()
    })
    .optional()
})

const finishedCheck = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("checked"),
    reused: z.boolean(),
    strict: z.boolean(),
    violations: z.array(violation),
    passes: passes.optional()
  }),
  z.object({ status: z.literal("off") })
])

const accessibility = z.discriminatedUnion("status", [
  finishedCheck,
  z.object({ status: z.literal("failed"), message: z.string() })
])

const outcome = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("captured"),
    pictureSize: viewportSchema.optional(),
    visual,
    accessibility,
    content: box.nullable(),
    ignored: ignored.optional(),
    test: test.optional()
  }),
  z.object({
    status: z.literal("failed"),
    pictureSize: viewportSchema.optional(),
    reason: failureReasonSchema,
    message: z.string(),
    image: image.nullable(),
    content: box.nullable(),
    isKnown: z.boolean().optional(),
    hasEarlierBaseline: z.boolean().optional(),
    test: test.optional()
  }),
  z.object({ status: z.literal("removed") })
])

const result = z
  .object({
    key: z.string(),
    storyId: name,
    title: z.string(),
    name: z.string(),
    mode: name,
    file: z.string().nullable(),
    hasTest: z.boolean(),
    durationMs: z.number(),
    viewport: viewportSchema.optional(),
    unchangedSince: z.string().optional(),
    baseline: baselineEntrySchema.extend({ image: image.nullable(), ignored: ignored.optional() }).nullable(),
    acceptedViolations: z.record(z.string(), z.number()),
    isFlaky: z.boolean().optional(),
    outcome,
    decisions: z.object({ image: z.null(), violations: z.null(), failure: approval }),
    heldApprovals: approval,
    ignoreReasons: approval
  })
  .refine(({ key, storyId, mode }) => key === captureKey(storyId, mode), "The key belongs to another story.")

const externalAnswer = z.object({
  url: z.url({ protocol: /^https?$/ }),
  request: z.object(Object.fromEntries(REQUEST_HEADERS.map((header) => [header, z.string().optional()]))),
  hash: z.string()
})

export const savedFileEntry = z.tuple([z.string(), z.string().nullable()])
export const savedAnswerEntry = z.tuple([z.string(), externalAnswer])

const version = z.object({
  pictureSize: viewportSchema.optional(),
  origin: z.string().optional(),
  approvedIgnored: ignored.optional(),
  test: test.optional(),
  pending: pending.optional(),
  fingerprint: z.string(),
  image,
  externalAnswers: z.array(z.string()),
  content: box.nullable(),
  viewport: viewportSchema.optional(),
  ignored: ignored.optional(),
  accessibility: finishedCheck
})

export const savedStoryEntry = z.tuple([
  z.string(),
  version.extend({ earlier: z.array(version).max(EARLIER_CAPTURES).optional() })
])

/** Checks what a run left for later ones. */
export const savedCapturesSchema: z.ZodType<CaptureFile> = z.object({
  commit: z.string(),
  settings: z.string(),
  environment,
  rendererId: z.string(),
  shared: z.string(),
  requestedFiles: z.array(savedFileEntry),
  externalAnswers: z.array(savedAnswerEntry),
  stories: z.array(savedStoryEntry)
})

const part = z.object({
  part: z.object({ index: z.int().positive(), count: z.int().positive() }),
  plannedKeys: z.array(z.string()),
  run: z.object({
    formatVersion: z.literal(1),
    id: z.string(),
    project: z.string(),
    branch: z.string(),
    commit: z.string(),
    title: z.string().nullable(),
    author: z.object({ name: z.string(), email: z.string() }).nullable(),
    startedAt: z.iso.datetime(),
    captureMs: z.number(),
    workers: z.number(),
    environment,
    modes: modesSchema,
    externalHosts: z.array(z.string()),
    unreachableHosts: z.array(z.string()),
    onlyStories: z.never("A part can't be about named stories only.").optional(),
    results: z.array(result),
    pictureSizes: z.never("Only a whole run has the sizes of its pictures.").optional(),
    missingPictures: z.never("Only a whole run knows which pictures are missing.").optional(),
    passedRules: passedRules.optional(),
    pullRequest: z.never("Only the service that has the repository knows the pull request.").optional(),
    earlyApprovals: approval,
    isClosed: z.never("Only the dashboard says that a pull request is closed.").optional(),
    review: z.null(),
    answers: z.never("A part has no review.").optional(),
    beforeReview: z.never("A part has no review.").optional(),
    decisionCommits: z.never("A part has no decisions.").optional()
  }),
  captures: savedCapturesSchema.nullable()
})

type WithoutOptional<T> = { [Key in keyof T]-?: WithoutOptional<T[Key]> }

/** Never, if a field of a run is missing above. A new optional one would otherwise get lost without a word. */
type CheckedPart = WithoutOptional<z.output<typeof part>> extends WithoutOptional<FinishedPart> ? FinishedPart : never

/**
 * Checks everything in a part of a run, because it can come from someone else's fork, and one bad value could keep the
 * dashboard from showing any run. A part can't hold approvals or links that run code. Fields that aren't listed here are
 * dropped, because a pull request can come with a newer Refracto than the one that saves its run.
 */
export const partSchema: z.ZodType<CheckedPart> = part
