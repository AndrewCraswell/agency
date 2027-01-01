import { z } from "zod"
import { isFarmAddress } from "../reviewAddress.ts"
import { readDomain } from "./organizationDomains.ts"
import { MOST_PICTURES } from "./source.ts"
import { REVIEW_GROUPS } from "./storyGroups.ts"

/** Large enough for a screenshot of a whole desktop. */
export const MOST_PICTURE_CHARACTERS = 8_000_000

const share = z.number().min(0).max(1)
const boxSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]).readonly()
const mentionSchema = z.object({ id: z.string(), name: z.string(), memberCount: z.int().nullable() })

const pictureSchema = z.object({
  url: z.string().startsWith("data:image/").max(MOST_PICTURE_CHARACTERS),
  width: z.number().positive(),
  height: z.number().positive(),
  scale: z.number().positive(),
  background: z.string()
})

const placeSchema = z.object({
  changeId: z.string(),
  shotId: z.string(),
  x: share,
  y: share,
  area: boxSchema.nullable(),
  part: z.string().nullable()
})

/** How many runs one answer has at most. */
export const MOST_FOUND_RUNS = 50

/** What someone looks for in the list of runs. An unknown name is an error, so that a typo doesn't list everything. */
export const runSearchSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(MOST_FOUND_RUNS).default(20),
  before: z
    .string()
    .regex(/^[\w-]+$/, "Expected the ID of a run.")
    .optional(),
  branch: z.string().optional(),
  pullRequest: z.coerce.number().int().positive().optional(),
  commit: z
    .string()
    .regex(/^[\da-f]{4,64}$/, "Expected at least 4 characters of a commit’s ID.")
    .optional(),
  author: z.string().min(1).optional(),
  state: z.array(z.enum(["capturing", "review", "replaced", "closed", "unchanged", "rejected", "approved", "failed"]))
})

/** More than a screen can show at once. */
const MOST_ROWS = 200

const partFields = {
  from: z.coerce.number().int().min(0).default(0),
  count: z.coerce.number().int().min(1).max(MOST_ROWS).default(MOST_ROWS)
}

export const listPartSchema = z.object(partFields)

export const storySearchSchema = z
  .object({ ...partFields, group: z.enum(REVIEW_GROUPS).optional(), text: z.string().default("") })
  .refine(({ from, group }) => from === 0 || group !== undefined, "Only one group at a time has a second page.")

export const reviewListSchema = z.object({
  ...partFields,
  group: z.enum(REVIEW_GROUPS).optional(),
  text: z.string().default(""),
  approveAll: z.boolean().optional(),
  verdict: z.enum(["approved", "rejected"]).optional(),
  brokenOnly: z.boolean().optional(),
  locate: z.string().optional(),
  edits: z
    .record(
      z.string(),
      z.object({
        group: z.enum(REVIEW_GROUPS),
        verdict: z.enum(["approved", "rejected"]).nullable(),
        ready: z.array(z.string()),
        waiting: z.array(z.string()),
        block: z
          .object({
            label: z.string(),
            reason: z.string(),
            tab: z.enum(["tests", "comments", "visual", "accessibility"])
          })
          .nullable()
      })
    )
    .optional()
})

export const submissionSchema = z.object({
  verdicts: z.record(z.string(), z.record(z.string(), z.enum(["approved", "rejected"]))),
  acceptedIssues: z.record(z.string(), z.record(z.string(), z.string())),
  acceptsFailures: z.boolean().optional(),
  approvesReady: z
    .object({
      seen: z.string(),
      leavesOpen: z.record(z.string(), z.array(z.string())).optional(),
      ignoresIssuesWith: z.string().min(1).optional()
    })
    .optional(),
  note: z.string(),
  mentions: z.array(mentionSchema).optional()
})

/** The longest name that an organization can have. */
export const LONGEST_ORGANIZATION_NAME = 100

export const newOrganizationSchema = z.object({ name: z.string().trim().min(1).max(LONGEST_ORGANIZATION_NAME) })

export const newProjectSchema = z
  .object({
    organizationId: z.string(),
    repository: z.string().min(1),
    folder: z.string(),
    name: z.string().trim().min(1),
    teamIds: z.array(z.string()),
    isOpenToEveryone: z.boolean()
  })
  .refine(({ teamIds, isOpenToEveryone }) => isOpenToEveryone || teamIds.length > 0, "Nobody could open this project.")

/** The address ends up in a file that runs in someone's repository, so it has to be one. */
export const workflowChoiceSchema = z.object({
  captureOn: z.union([z.enum(["refracto", "github"]), z.string().refine(isFarmAddress)]).nullable()
})

export const organizationChangeSchema = z
  .object({ ...newOrganizationSchema.shape, newPeopleRole: z.enum(["reviewer", "viewer"]) })
  .partial()

/** People can also type an email address or a link, but the app only sends the domain in it. */
export const newDomainSchema = z.object({
  name: z.string().refine((name) => readDomain(name).domain === name, "This domain can’t belong to an organization.")
})

export const teamNameSchema = z.object({ name: z.string().trim().min(1) })
export const personIdsSchema = z.object({ personIds: z.array(z.string()) })
export const projectIdsSchema = z.object({ projectIds: z.array(z.string()) })

export const newTeamSchema = z.object({
  ...teamNameSchema.shape,
  ...personIdsSchema.shape,
  ...projectIdsSchema.shape
})

export const deletedTeamSchema = z.object({ opensTo: z.enum(["admins", "everyone"]) })
export const teamApprovalSchema = z.object({ approval: z.enum(["can", "must"]) })

const organizationRoleSchema = z.enum(["admin", "reviewer", "viewer"])

export const newInvitationsSchema = z
  .object({
    emails: z.array(z.email()).min(1),
    role: organizationRoleSchema,
    teamIds: z.array(z.string()),
    projectId: z.string().nullable()
  })
  .refine(
    ({ role, teamIds, projectId }) => projectId === null || (role !== "admin" && teamIds.length === 0),
    "A guest can’t be an admin or in a team."
  )

export const organizationPersonChangeSchema = z
  .object({
    role: organizationRoleSchema,
    teamIds: z.array(z.string()),
    isGuest: z.literal(false)
  })
  .partial()

export const projectChangeSchema = z
  .object({
    name: z.string().trim().min(1),
    folder: z.string(),
    teamIds: z.array(z.string()),
    isOpenToEveryone: z.boolean()
  })
  .partial()

export const messageSchema = z
  .object({
    text: z.string().trim(),
    mentions: z.array(mentionSchema),
    pictures: z.array(pictureSchema).max(MOST_PICTURES)
  })
  .refine(({ text, pictures }) => text || pictures.length > 0, "Write something, or add a picture.")

/** A message as it is saved. Its pictures are files of the project by then. */
export const savedMessageSchema = z.object({
  text: z.string(),
  mentions: z.array(mentionSchema),
  pictures: z.array(pictureSchema.omit({ url: true }).extend({ file: z.string() }))
})

export type SavedMessage = z.infer<typeof savedMessageSchema>

/** What is saved with a conversation, besides who wrote it and whether it is resolved. */
export const savedSubjectSchema = z.object({
  runId: z.string(),
  /** When that run started. Later runs of the same branch show the conversation, too. */
  runStartedAt: z.string(),
  pullRequest: z.number().nullable(),
  isBlocking: z.boolean(),
  place: placeSchema.nullable(),
  /** What people were looking at when they wrote it. This one already has an address, because it belongs to a run. */
  picture: pictureSchema
    .extend({ url: z.string(), previewUrl: z.string().optional(), content: boxSchema.optional() })
    .nullable(),
  /** The review whose note it starts with. */
  note: z.object({ id: z.string(), createdAt: z.string() }).nullable()
})

export type SavedSubject = z.infer<typeof savedSubjectSchema>

export const conversationSchema = z.object({
  place: placeSchema.nullable(),
  isBlocking: z.boolean(),
  message: messageSchema
})

export const conversationChangeSchema = z.object({
  isResolved: z.boolean().optional(),
  isBlocking: z.boolean().optional(),
  isUnread: z.boolean().optional(),
  place: placeSchema.optional()
})

export const messageChangeSchema = z.object({
  text: z.string().trim().optional(),
  mentions: z.array(mentionSchema).optional(),
  isDeleted: z.boolean().optional(),
  reaction: z.object({ emoji: z.string().min(1), isOn: z.boolean() }).optional()
})

export const reviewersSchema = z.object({ personIds: z.array(z.string()).min(1).max(50), isOptional: z.boolean() })

export const emailSettingsSchema = z.object({
  topics: z.array(z.enum(["mention", "outcome", "reply", "resolved", "review"])),
  pace: z.enum(["daily", "hourly", "now"])
})

export const reviewSettingsChangeSchema = z.object({
  neededApprovals: z.int().positive().optional(),
  reviewerEditors: z.enum(["author", "nobody", "team"]).optional(),
  renewal: z.enum(["always", "changed", "never"]).optional()
})

export const ruleSchema = z.object({
  reviewer: z.object({ kind: z.enum(["group", "person"]), id: z.string().min(1) }),
  condition: z.enum(["always", "issues", "look", "many", "new"]),
  isOptional: z.boolean()
})

/** Null marks all of them as read. */
export const readNoticesSchema = z.object({ id: z.string().min(1).nullable() })
