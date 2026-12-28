import { z } from "zod"
import { readDomain } from "./companyDomains.ts"
import { MOST_PICTURES } from "./source.ts"

/** Large enough for a screenshot of a whole desktop. */
export const MOST_PICTURE_CHARACTERS = 8_000_000

const share = z.number().min(0).max(1)
const boxSchema = z.tuple([z.number(), z.number(), z.number(), z.number()])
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

export const submissionSchema = z.object({
  verdicts: z.record(z.string(), z.record(z.string(), z.enum(["approved", "rejected"]))),
  acceptedIssues: z.record(z.string(), z.record(z.string(), z.string())),
  acceptsFailures: z.boolean().optional(),
  note: z.string(),
  mentions: z.array(mentionSchema).optional()
})

/** The longest name that a company can have. */
export const LONGEST_COMPANY_NAME = 100

export const newCompanySchema = z.object({ name: z.string().trim().min(1).max(LONGEST_COMPANY_NAME) })

export const newProjectSchema = z
  .object({
    companyId: z.string(),
    repository: z.string().min(1),
    folder: z.string(),
    name: z.string().trim().min(1),
    teamIds: z.array(z.string()),
    isOpenToEveryone: z.boolean()
  })
  .refine(({ teamIds, isOpenToEveryone }) => isOpenToEveryone || teamIds.length > 0, "Nobody could open this project.")

export const companyChangeSchema = z
  .object({ name: z.string().trim().min(1), newPeopleRole: z.enum(["reviewer", "viewer"]) })
  .partial()

/** People can also type an email address or a link, but the app only sends the domain in it. */
export const newDomainSchema = z.object({
  name: z.string().refine((name) => readDomain(name).domain === name, "This domain can’t belong to a company.")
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

const companyRoleSchema = z.enum(["admin", "reviewer", "viewer"])

export const newInvitationsSchema = z
  .object({
    emails: z.array(z.email()).min(1),
    role: companyRoleSchema,
    teamIds: z.array(z.string()),
    projectId: z.string().nullable()
  })
  .refine(
    ({ role, teamIds, projectId }) => projectId === null || (role !== "admin" && teamIds.length === 0),
    "A guest can’t be an admin or in a team."
  )

export const companyPersonChangeSchema = z
  .object({
    role: companyRoleSchema,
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

export const settingsSchema = z.object({
  ignoreBelowPercent: z.number().min(0),
  flakyAfterRuns: z.int().positive().nullable(),
  blocksNewIssues: z.boolean()
})

export const messageSchema = z
  .object({
    text: z.string().trim(),
    mentions: z.array(mentionSchema),
    pictures: z.array(pictureSchema).max(MOST_PICTURES)
  })
  .refine(({ text, pictures }) => text || pictures.length > 0, "Write something, or add a picture.")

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

export const reviewerSchema = z.object({ isOptional: z.boolean() })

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

export const noticesSchema = z.object({ ids: z.array(z.string()), isUnread: z.boolean() })
