import { withParsedInput } from "@repo/legislation-core/input"
import { z } from "zod"
import { pageSchema, resourceSchema } from "./envelopes"

const cursor = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .max(2048)
  .optional()

const limit = z.int().min(1).max(100).default(20)

export const legalEditionsRequestSchema = z
  .strictObject({
    sourceId: z.enum(["ecfr", "govinfo-cfr"]).optional(),
    issuedFrom: z.iso.date().optional(),
    issuedTo: z.iso.date().optional(),
    cursor,
    limit
  })
  .superRefine((value, ctx) => {
    if (value.issuedFrom !== undefined && value.issuedTo !== undefined && value.issuedFrom > value.issuedTo) {
      ctx.addIssue({ code: "custom", message: "Issue date range is reversed" })
    }
  })

export type LegalEditionsRequest = z.input<typeof legalEditionsRequestSchema>

export const legalEditionSchema = z.strictObject({
  id: z.uuid(),
  codeId: z.uuid(),
  sourceId: z.enum(["ecfr", "govinfo-cfr"]),
  jurisdictionId: z.literal("jurisdiction:us"),
  rightsProfileId: z.string().min(1),
  sourceObservationId: z.string().regex(/^[a-f0-9]{64}$/),
  nativeKey: z.string().min(1).max(1024),
  sourceRevision: z.string().min(1).max(2048),
  sourceUrl: z.url(),
  issueDate: z.iso.date().nullable(),
  sourceCurrencyDate: z.iso.date().nullable(),
  publishedAt: z.iso.datetime(),
  scope: z.enum(["current_code_snapshot", "annual_volume"])
})

export const legalEditionsResponseSchema = pageSchema.extend({ data: z.array(legalEditionSchema).max(100) })

export const legalEditionDetailSchema = legalEditionSchema.extend({
  publishedMembers: z.int().positive(),
  isCurrent: z.boolean(),
  annualVolume: z
    .strictObject({
      annualEditionId: z.string().regex(/^[a-f0-9]{64}$/),
      codeId: z.uuid(),
      packageYear: z.int().min(1996).max(9999),
      revisionDate: z.iso.date(),
      volume: z.int().positive(),
      expectedVolumes: z.int().min(1).max(200),
      coverage: z.json()
    })
    .nullable()
})

export const legalEditionResponseSchema = resourceSchema.extend({ data: legalEditionDetailSchema })

export const validateLegalEditionResponse = withParsedInput(
  legalEditionResponseSchema,
  (response, editionId: string) => {
    const id = z.uuid().parse(editionId)

    if (
      response.data.id !== id ||
      (response.data.isCurrent && response.data.sourceId !== "ecfr") ||
      (response.data.annualVolume === null) !== (response.data.sourceId === "ecfr") ||
      (response.data.annualVolume !== null &&
        (response.data.annualVolume.codeId !== response.data.codeId ||
          response.data.annualVolume.volume > response.data.annualVolume.expectedVolumes))
    ) {
      throw new Error("legal_edition_response_mismatch")
    }

    return response
  }
)

export const legalProvisionsRequestSchema = z
  .strictObject({
    editionId: z.uuid().optional(),
    asOf: z.iso.date().optional(),
    traversal: z.enum(["children", "all"]).default("children"),
    parentId: z.uuid().optional(),
    nodeKind: z
      .string()
      .regex(/^[a-z][a-z0-9_-]*$/)
      .max(64)
      .optional(),
    cursor,
    limit
  })
  .superRefine((value, ctx) => {
    if (value.editionId !== undefined && value.asOf !== undefined) {
      ctx.addIssue({ code: "custom", message: "Choose editionId or asOf" })
    }

    if (value.traversal === "all" && value.parentId !== undefined) {
      ctx.addIssue({ code: "custom", message: "All-node enumeration cannot specify a parent" })
    }
  })

export type LegalProvisionsRequest = z.input<typeof legalProvisionsRequestSchema>

export const legalProvisionSummarySchema = z.strictObject({
  id: z.uuid(),
  codeId: z.uuid(),
  editionId: z.uuid(),
  versionId: z.uuid(),
  parentId: z.uuid().nullable(),
  ordinal: z.int().nonnegative(),
  nativeId: z.string().min(1).max(4096),
  nodeKind: z.string().min(1).max(64),
  heading: z.string().max(16384),
  sourceLocator: z.string().min(1).max(4096),
  hasChildren: z.boolean(),
  textUrl: z.string().startsWith("/api/legal/versions/")
})

export const legalProvisionsResponseSchema = pageSchema.extend({
  data: z.array(legalProvisionSummarySchema).max(100),
  meta: pageSchema.shape.meta.extend({ selectedEdition: legalEditionSchema })
})

export const legalProvisionRequestSchema = z
  .strictObject({
    editionId: z.uuid().optional(),
    versionId: z.uuid().optional(),
    asOf: z.iso.date().optional()
  })
  .superRefine((value, context) => {
    if (value.asOf !== undefined && (value.editionId !== undefined || value.versionId !== undefined)) {
      context.addIssue({ code: "custom", message: "Choose edition/version or asOf" })
    }
  })

export type LegalProvisionRequest = z.input<typeof legalProvisionRequestSchema>

export const legalProvisionVersionSchema = z.strictObject({
  id: z.uuid(),
  provisionId: z.uuid(),
  codeId: z.uuid(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  inputContract: z.string().min(1).max(256),
  heading: z.string().max(16_384),
  nodeKind: z.string().min(1).max(64),
  language: z.string().min(2).max(64)
})

export const legalProvisionContextSchema = z.strictObject({
  edition: legalEditionSchema,
  parentId: z.uuid().nullable(),
  ordinal: z.int().nonnegative(),
  nativeId: z.string().min(1).max(4096),
  sourceLocator: z.string().min(1).max(4096),
  isLatestValidated: z.boolean(),
  textUrl: z.string().startsWith("/api/legal/versions/")
})

export const legalProvisionDetailSchema = z.strictObject({
  id: z.uuid(),
  codeId: z.uuid(),
  identityKey: z.string().min(1).max(4096),
  identityBasis: z.string().min(1).max(128),
  selectedVersion: legalProvisionVersionSchema,
  selectedContext: legalProvisionContextSchema.nullable(),
  textPreview: z.string().max(500),
  previewTruncated: z.boolean()
})

export const legalProvisionResponseSchema = resourceSchema.extend({ data: legalProvisionDetailSchema })

export const legalProvisionVersionsRequestSchema = z.strictObject({
  sourceId: z.enum(["ecfr", "govinfo-cfr"]).optional(),
  cursor,
  limit
})

export type LegalProvisionVersionsRequest = z.input<typeof legalProvisionVersionsRequestSchema>

export const legalProvisionVersionSummarySchema = legalProvisionVersionSchema.extend({
  firstObservedAt: z.iso.datetime(),
  lastObservedAt: z.iso.datetime(),
  editionCount: z.int().positive()
})

export const legalProvisionVersionsResponseSchema = pageSchema.extend({
  data: z.array(legalProvisionVersionSummarySchema).max(100)
})

export const legalProvisionEditionsRequestSchema = z.strictObject({
  versionId: z.uuid().optional(),
  sourceId: z.enum(["ecfr", "govinfo-cfr"]).optional(),
  cursor,
  limit
})

export type LegalProvisionEditionsRequest = z.input<typeof legalProvisionEditionsRequestSchema>

export const legalProvisionEditionMembershipSchema = legalProvisionContextSchema.extend({
  provisionId: z.uuid(),
  versionId: z.uuid()
})

export const legalProvisionEditionsResponseSchema = pageSchema.extend({
  data: z.array(legalProvisionEditionMembershipSchema).max(100)
})

function validPage(page: z.infer<typeof pageSchema>, count: number, requestedLimit: number) {
  return (
    page.meta.limit === requestedLimit &&
    count <= requestedLimit &&
    page.meta.truncated === (page.meta.nextCursor !== null) &&
    (page.links.next === null) === (page.meta.nextCursor === null)
  )
}

export const validateLegalEditionsResponse = withParsedInput(
  legalEditionsResponseSchema,
  (page, codeId: string, query: LegalEditionsRequest) => {
    const input = legalEditionsRequestSchema.parse(query)

    if (
      !validPage(page, page.data.length, input.limit) ||
      new Set(page.data.map((row) => row.id)).size !== page.data.length ||
      page.data.some(
        (row) =>
          row.codeId !== codeId ||
          (input.sourceId !== undefined && row.sourceId !== input.sourceId) ||
          (input.issuedFrom !== undefined && (row.issueDate === null || row.issueDate < input.issuedFrom)) ||
          (input.issuedTo !== undefined && (row.issueDate === null || row.issueDate > input.issuedTo))
      )
    ) {
      throw new Error("legal_editions_response_mismatch")
    }

    return page
  }
)

export const validateLegalProvisionsResponse = withParsedInput(
  legalProvisionsResponseSchema,
  (page, codeId: string, query: LegalProvisionsRequest) => {
    const input = legalProvisionsRequestSchema.parse(query)
    const edition = page.meta.selectedEdition

    if (
      !validPage(page, page.data.length, input.limit) ||
      edition.codeId !== codeId ||
      (input.editionId !== undefined && edition.id !== input.editionId) ||
      new Set(page.data.map((row) => row.id)).size !== page.data.length ||
      page.data.some(
        (row, index) =>
          row.codeId !== codeId ||
          row.editionId !== edition.id ||
          (input.traversal === "children" && row.parentId !== (input.parentId ?? null)) ||
          (input.nodeKind !== undefined && row.nodeKind !== input.nodeKind) ||
          (index > 0 && row.ordinal <= page.data[index - 1]!.ordinal) ||
          row.textUrl !== `/api/legal/versions/${row.versionId}/text?editionId=${edition.id}`
      )
    ) {
      throw new Error("legal_provisions_response_mismatch")
    }

    return page
  }
)

export const validateLegalProvisionResponse = withParsedInput(
  legalProvisionResponseSchema,
  (response, provisionId: string, query: LegalProvisionRequest) => {
    const id = z.uuid().parse(provisionId)
    const input = legalProvisionRequestSchema.parse(query)
    const { data } = response
    const context = data.selectedContext

    if (
      data.id !== id ||
      data.selectedVersion.provisionId !== id ||
      data.selectedVersion.codeId !== data.codeId ||
      (input.versionId !== undefined && data.selectedVersion.id !== input.versionId) ||
      (input.editionId !== undefined && context?.edition.id !== input.editionId) ||
      (input.versionId !== undefined && input.editionId === undefined && context !== null) ||
      (input.versionId === undefined && context === null) ||
      (context !== null &&
        (context.edition.codeId !== data.codeId ||
          context.textUrl !== `/api/legal/versions/${data.selectedVersion.id}/text?editionId=${context.edition.id}`)) ||
      (data.previewTruncated && data.textPreview.length !== 500)
    ) {
      throw new Error("legal_provision_response_mismatch")
    }

    return response
  }
)

export const validateLegalProvisionVersionsResponse = withParsedInput(
  legalProvisionVersionsResponseSchema,
  (page, provisionId: string, query: LegalProvisionVersionsRequest) => {
    const id = z.uuid().parse(provisionId)
    const input = legalProvisionVersionsRequestSchema.parse(query)

    if (
      !validPage(page, page.data.length, input.limit) ||
      new Set(page.data.map((row) => row.id)).size !== page.data.length ||
      page.data.some(
        (row, index) =>
          row.provisionId !== id ||
          row.firstObservedAt > row.lastObservedAt ||
          (index > 0 &&
            (row.firstObservedAt > page.data[index - 1]!.firstObservedAt ||
              (row.firstObservedAt === page.data[index - 1]!.firstObservedAt && row.id <= page.data[index - 1]!.id)))
      )
    ) {
      throw new Error("legal_provision_versions_response_mismatch")
    }

    return page
  }
)

export const validateLegalProvisionEditionsResponse = withParsedInput(
  legalProvisionEditionsResponseSchema,
  (page, provisionId: string, query: LegalProvisionEditionsRequest) => {
    const id = z.uuid().parse(provisionId)
    const input = legalProvisionEditionsRequestSchema.parse(query)

    if (
      !validPage(page, page.data.length, input.limit) ||
      new Set(page.data.map((row) => row.edition.id)).size !== page.data.length ||
      page.data.some(
        (row, index) =>
          row.provisionId !== id ||
          (input.versionId !== undefined && row.versionId !== input.versionId) ||
          (input.sourceId !== undefined && row.edition.sourceId !== input.sourceId) ||
          (index > 0 && row.edition.id <= page.data[index - 1]!.edition.id) ||
          row.textUrl !== `/api/legal/versions/${row.versionId}/text?editionId=${row.edition.id}`
      )
    ) {
      throw new Error("legal_provision_editions_response_mismatch")
    }

    return page
  }
)
