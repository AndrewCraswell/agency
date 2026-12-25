import { createHash } from "node:crypto"
import type { LegislationDatabase } from "@repo/legislation-core/database/database"
import {
  amendmentActions,
  amendmentEmbeddings,
  amendmentSectionSearch,
  amendments,
  billActions,
  billDocuments,
  billOrganizations,
  billRelations,
  billSponsors,
  bills,
  calendarEntries,
  documentSections,
  documentSectionEmbeddings,
  eventAgendaItems,
  eventBills,
  eventDocuments,
  eventOutcomeLinks,
  eventParticipants,
  legislativeEvents,
  legislativeSessions,
  legislativeTerms,
  organizationMemberships,
  organizations,
  people,
  personAliases,
  jurisdictions,
  supportingMaterialLinks,
  supportingMaterialSections,
  supportingMaterials,
  votePositions,
  votes
} from "@repo/legislation-core/database/schema/schema"
import { billProgressClassifications, normalizeBillAction } from "@repo/legislation-core/domain/bill-action"
import { billActionOrder, billActionTimestamp } from "@repo/legislation-core/domain/bill-action-timestamp"
import { LegislationError, postgresErrorCode } from "@repo/legislation-core/domain/errors"
import {
  openStatesBillStatus,
  openStatesStatusClassifications
} from "@repo/legislation-core/domain/openstates-bill-status"
import { validateVoteDateRange, type VoteDateRange } from "@repo/legislation-core/domain/vote-date-range"
import {
  embeddingQueryRouteFor,
  embeddingRouteFor,
  type EmbeddingSearchTool
} from "@repo/legislation-core/embeddings/embedding-routing"
import type { JsonValue } from "@repo/legislation-core/input"
import { isDataObject } from "@repo/legislation-core/input"
import { analyzeLegislation } from "@repo/legislation-core/research/analytics"
import { describeAnalytics } from "@repo/legislation-core/research/analytics-catalog"
import type { AnalyticsQuery } from "@repo/legislation-core/research/analytics-contract"
import { readRecordCollection, readSupportingMaterialLinks } from "@repo/legislation-core/research/record-collections"
import type { RecordCollectionInput, RecordResolutionInput } from "@repo/legislation-core/research/record-contracts"
import { resolveRecord, publishedNameMatches } from "@repo/legislation-core/research/record-resolution"
import {
  and,
  arrayContains,
  arrayOverlaps,
  asc,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  lte,
  sql,
  type SQL,
  type SQLWrapper
} from "drizzle-orm"
import { alias, unionAll } from "drizzle-orm/pg-core"
import { isNumber, isString } from "es-toolkit"
import type { RetrievalModelClient } from "../../services/openrouter/openrouter-retrieval"
import {
  observeDatabaseQueryWithoutTelemetry,
  type DatabasePoolName,
  type DatabaseQueryName,
  type DatabaseQueryObserver
} from "../../services/sentry/databaseQueryTelemetry"
import {
  decodeAmendmentSearchCursor,
  encodeAmendmentSearchCursor,
  fuseAmendmentSearchCandidates,
  type AmendmentSearchCandidate,
  type AmendmentSearchInput as ApiAmendmentSearchInput,
  type AmendmentSearchPage
} from "../search/amendment-search"
import type { RankedPassageSearch } from "../search/ranked-passage-search"
import type {
  BillSearchCandidate,
  BillSearchResultPage,
  PassageSearchInput,
  PassageSearchResultPage,
  SearchInput
} from "../search/search"
import {
  encodeSearchCursor,
  lexicalBillSearch,
  lexicalPassageSearch,
  encodePassageSearchCursor,
  embeddingLiteral,
  paginateCappedSearchRows,
  paginateSearchRows,
  reciprocalRankFusionWithScores,
  semanticBillSearch,
  semanticDocumentAmendmentSearch,
  semanticPassageSearch,
  semanticStructuredAmendmentSearch,
  semanticSupportingMaterialSearch,
  validatePassageSearchInput,
  validateSearchInput
} from "../search/search"
import { createAnalyticsTelemetry } from "./analytics-telemetry"
import { createDocumentComparisonPage, parseDocumentComparisonRequest } from "./document-comparison"
import {
  assertBillRelatedParentExists,
  BILL_RELATION_CLASSIFICATIONS,
  listBillRelatedBills
} from "./persistence/queries/bill-related-read"
import { findChangeEvents, type CanonicalChangeType } from "./persistence/queries/changes"
import { readDocumentDiff } from "./persistence/queries/document-diff-read"
import { voteDateBound, voteSortTimestamp } from "./persistence/queries/vote-occurrence"

const CHILD_LIMIT = 100
const SECTION_LIMIT = 50
const MATERIAL_LINK_PREVIEW_LIMIT = 25
const DETAIL_PREVIEW_LIMIT = 1000
const { text: _documentText, ...documentMetadataColumns } = getTableColumns(billDocuments)

const documentBillColumns = {
  id: bills.id,
  identifier: bills.identifier,
  title: bills.title,
  sessionId: bills.sessionId
}

const DETAIL_RESPONSE_TARGET_BYTES = 750_000
const DOCUMENT_AMENDMENT_ID_PREFIX = "amendment:document:"
const LEXICAL_SUPPORTING_MATERIAL_CANDIDATE_LIMIT = 250
const LEXICAL_SUPPORTING_MATERIAL_SEARCH_TIMEOUT_MS = 5_000
const LEXICAL_AMENDMENT_SECTION_CANDIDATE_LIMIT = 5_000

const amendmentSearchDocumentColumns = {
  id: billDocuments.id,
  billId: billDocuments.billId,
  title: billDocuments.title,
  documentDate: billDocuments.documentDate,
  sourceUrl: billDocuments.sourceUrl,
  createdAt: billDocuments.createdAt,
  updatedAt: billDocuments.updatedAt
}

function coverageWarnings(itemCount: number, domain: string): string[] {
  return itemCount === 0
    ? [`No ${domain} matched. Availability is source-dependent; an empty result does not prove none exist.`]
    : []
}

function isTransientSupportingMaterialSearchFailure(cause: unknown): boolean {
  if (cause instanceof LegislationError) {
    return cause.category === "dependency_unavailable" && cause.details?.retryable === true
  }

  const code = postgresErrorCode(cause)

  return (
    code === "57014" ||
    code === "53300" ||
    code === "57P01" ||
    code === "57P02" ||
    code === "57P03" ||
    code?.startsWith("08") === true
  )
}

type HybridBranches<Semantic, Lexical> = Readonly<{ lexical?: Lexical; semantic?: Semantic; warnings: string[] }>

export function resolveSupportingMaterialHybridBranches<Semantic, Lexical>(
  semanticResult: PromiseSettledResult<Semantic>,
  lexicalResult: PromiseSettledResult<Lexical>
): HybridBranches<Semantic, Lexical> {
  if (semanticResult.status === "rejected" && !isTransientSupportingMaterialSearchFailure(semanticResult.reason)) {
    throw semanticResult.reason
  }

  if (lexicalResult.status === "rejected" && !isTransientSupportingMaterialSearchFailure(lexicalResult.reason)) {
    throw lexicalResult.reason
  }

  if (semanticResult.status === "rejected" && lexicalResult.status === "rejected") {
    throw semanticResult.reason
  }

  if (semanticResult.status === "rejected") {
    return {
      lexical: lexicalResult.status === "fulfilled" ? lexicalResult.value : undefined,
      warnings: ["Semantic retrieval timed out. Results use lexical matching only."]
    }
  }

  if (lexicalResult.status === "rejected") {
    return {
      semantic: semanticResult.value,
      warnings: ["Lexical retrieval timed out. Results use semantic matching only."]
    }
  }

  return { lexical: lexicalResult.value, semantic: semanticResult.value, warnings: [] }
}

async function lexicalAmendmentCandidates(
  database: LegislationDatabase,
  input: ApiAmendmentSearchInput,
  limit: number,
  candidateIds?: { document: readonly string[]; structured: readonly string[] }
): Promise<Array<AmendmentSearchCandidate[]>> {
  const [structuredRows, documentRows] = await Promise.all([
    input.recordTypes?.includes("document") || candidateIds?.structured.length === 0
      ? Promise.resolve([])
      : buildStructuredAmendmentLexicalQuery(database, input, limit, candidateIds?.structured),
    input.recordTypes?.includes("structured") ||
    input.sponsorPersonIds !== undefined ||
    input.statuses !== undefined ||
    candidateIds?.document.length === 0
      ? Promise.resolve([])
      : buildDocumentAmendmentLexicalQuery(database, input, limit, candidateIds?.document)
  ])

  return [
    structuredRows.map(({ amendment, identifierMatches, metadataMatches, rank, snippet }) => ({
      amendment,
      lexicalScore: finiteSearchScore(rank),
      matchedFields: structuredMatchedFields(identifierMatches, metadataMatches),
      recordType: "structured" as const,
      rerankScore: null,
      score: finiteSearchScore(rank),
      semanticScore: null,
      snippet
    })),
    documentRows.map(({ bill, document, identifierMatches, rank, snippet, textMatches }) => ({
      document,
      jurisdictionId: bill.jurisdictionId,
      lexicalScore: finiteSearchScore(rank),
      matchedFields: documentMatchedFields(identifierMatches, textMatches),
      recordType: "document" as const,
      rerankScore: null,
      score: finiteSearchScore(rank),
      semanticScore: null,
      snippet
    }))
  ]
}

/**
 * Rank the narrow, synchronously maintained amendment projection, not the full
 * section corpus. Canonical parent filters still apply before choosing winners.
 * Disjoint branches preserve NULL-vector eligibility and exact section scores;
 * full document hydration and headlines happen only after the final page.
 */
export function buildDocumentAmendmentLexicalQuery(
  database: Omit<LegislationDatabase, "$client">,
  input: ApiAmendmentSearchInput,
  limit: number,
  candidateDocumentIds?: readonly string[]
) {
  const query = sql`websearch_to_tsquery('english', ${input.query})`
  const documentTitleVector = sql`${amendmentSectionSearch.titleVector}`
  const titleMatches = sql<boolean>`${documentTitleVector} @@ ${query}`
  const sectionMatches = sql<boolean>`${amendmentSectionSearch.sectionVector} @@ ${query}`
  const sectionRank = sql<number>`ts_rank_cd(${amendmentSectionSearch.sectionVector}, ${query})`
  const titleRank = sql<number>`ts_rank_cd(${documentTitleVector}, ${query})`

  const billFilters = and(
    input.jurisdictionIds === undefined ? undefined : inArray(bills.jurisdictionId, input.jurisdictionIds),
    input.sessionIds === undefined ? undefined : inArray(bills.sessionId, input.sessionIds)
  )

  const filters = and(
    documentSearchFilters({ ...input, jurisdictionIds: undefined, sessionIds: undefined }),
    billFilters
  )

  const projectionFilter =
    candidateDocumentIds === undefined ? undefined : inArray(amendmentSectionSearch.documentId, candidateDocumentIds)

  const matchingSections = database
    .select({
      documentId: sql<string>`${amendmentSectionSearch.documentId}`.as("document_id"),
      identifierMatches: titleMatches.as("identifier_matches"),
      rank: sql<number>`${sectionRank} + ${titleRank}`.as("rank"),
      sectionId: sql<string>`${amendmentSectionSearch.sectionId}`.as("section_id"),
      textMatches: sql<boolean>`true`.as("text_matches")
    })
    .from(amendmentSectionSearch)
    // Rank the compact, indexed projection before touching the 26 GB parent
    // document relation. The prior join made broad terms perform random parent
    // lookups for every matching section and exhausted the API deadline.
    .where(and(projectionFilter, sectionMatches))
    .orderBy(desc(sectionRank), asc(amendmentSectionSearch.sectionId))
    .limit(LEXICAL_AMENDMENT_SECTION_CANDIDATE_LIMIT)

  const titleOnlySections = database
    .select({
      documentId: sql<string>`${amendmentSectionSearch.documentId}`.as("document_id"),
      identifierMatches: sql<boolean>`true`.as("identifier_matches"),
      rank: titleRank.as("rank"),
      sectionId: sql<string>`min(${amendmentSectionSearch.sectionId})`.as("section_id"),
      textMatches: sql<boolean>`false`.as("text_matches")
    })
    .from(amendmentSectionSearch)
    .where(and(projectionFilter, titleMatches, sql`not (${sectionMatches})`))
    .groupBy(amendmentSectionSearch.documentId, amendmentSectionSearch.titleVector)
    .orderBy(desc(titleRank), asc(amendmentSectionSearch.documentId))
    .limit(LEXICAL_AMENDMENT_SECTION_CANDIDATE_LIMIT)

  const documentCandidates = database
    .$with("amendment_document_lexical_candidates")
    .as(unionAll(matchingSections, titleOnlySections))

  const rankedCandidates = database.$with("amendment_document_lexical_ranked").as(
    database
      .select({
        documentId: documentCandidates.documentId,
        identifierMatches: documentCandidates.identifierMatches,
        rank: documentCandidates.rank,
        rowNumber:
          sql<number>`row_number() over (partition by ${documentCandidates.documentId} order by ${documentCandidates.rank} desc, ${documentCandidates.sectionId} asc)`.as(
            "row_number"
          ),
        sectionId: documentCandidates.sectionId,
        textMatches: documentCandidates.textMatches
      })
      .from(documentCandidates)
  )

  const rankedDocumentId = sql<string>`"amendment_document_lexical_ranked"."document_id"`
  const rankedIdentifierMatches = sql<boolean>`"amendment_document_lexical_ranked"."identifier_matches"`
  const rankedRank = sql<number>`"amendment_document_lexical_ranked"."rank"`
  const rankedRowNumber = sql<number>`"amendment_document_lexical_ranked"."row_number"`
  const rankedSectionId = sql<string>`"amendment_document_lexical_ranked"."section_id"`
  const rankedTextMatches = sql<boolean>`"amendment_document_lexical_ranked"."text_matches"`

  const page = database.$with("amendment_document_lexical_page").as(
    database
      .select({
        documentId: rankedDocumentId.as("page_document_id"),
        identifierMatches: rankedIdentifierMatches.as("identifier_matches"),
        rank: rankedRank.as("rank"),
        sectionId: rankedSectionId.as("section_id"),
        textMatches: rankedTextMatches.as("text_matches")
      })
      .from(rankedCandidates)
      .innerJoin(billDocuments, eq(billDocuments.id, rankedDocumentId))
      .innerJoin(bills, eq(bills.id, billDocuments.billId))
      .where(and(eq(rankedRowNumber, 1), filters))
      .orderBy(desc(rankedRank), asc(rankedDocumentId))
      .limit(limit)
  )

  const snippet = sql<string>`left(ts_headline('english', ${documentSections.text}, ${query}, 'MaxWords=35, MinWords=10, MaxFragments=1'), 1000)`

  return database
    .with(documentCandidates, rankedCandidates, page)
    .select({
      bill: { jurisdictionId: bills.jurisdictionId },
      document: amendmentSearchDocumentColumns,
      identifierMatches: page.identifierMatches,
      rank: page.rank,
      snippet,
      textMatches: page.textMatches
    })
    .from(page)
    .innerJoin(billDocuments, eq(billDocuments.id, page.documentId))
    .innerJoin(bills, eq(bills.id, billDocuments.billId))
    .innerJoin(documentSections, eq(documentSections.id, page.sectionId))
    .orderBy(desc(page.rank), asc(page.documentId))
}

export function buildStructuredAmendmentLexicalQuery(
  database: LegislationDatabase,
  input: ApiAmendmentSearchInput,
  limit: number,
  candidateAmendmentIds?: readonly string[]
) {
  const query = sql`websearch_to_tsquery('english', ${input.query})`
  const vector = sql`setweight(to_tsvector('english', coalesce(${amendments.printedIdentifier}, '')), 'A') || setweight(to_tsvector('english', coalesce(${amendments.purpose}, '')), 'B') || setweight(to_tsvector('english', coalesce(${amendments.description}, '')), 'C')`
  const identifierVector = sql`to_tsvector('english', coalesce(${amendments.printedIdentifier}, ''))`
  const metadataVector = sql`to_tsvector('english', concat_ws(' ', ${amendments.purpose}, ${amendments.description}))`

  return database
    .select({
      amendment: amendments,
      identifierMatches: sql<boolean>`${identifierVector} @@ ${query}`,
      metadataMatches: sql<boolean>`${metadataVector} @@ ${query}`,
      rank: sql<number>`ts_rank_cd(${vector}, ${query})`,
      snippet: sql<string>`left(ts_headline('english', concat_ws(' ', ${amendments.purpose}, ${amendments.description}), ${query}, 'MaxWords=35, MinWords=10, MaxFragments=1'), 1000)`
    })
    .from(amendments)
    .where(
      and(
        isNotNull(amendments.billId),
        structuredSearchFilters(input),
        candidateAmendmentIds === undefined ? undefined : inArray(amendments.id, candidateAmendmentIds),
        sql`${vector} @@ ${query}`
      )
    )
    .orderBy(desc(sql`ts_rank_cd(${vector}, ${query})`), asc(amendments.id))
    .limit(limit)
}

export function buildSemanticAmendmentCandidateQueries(
  database: LegislationDatabase,
  input: ApiAmendmentSearchInput,
  embedding: number[],
  limit: number
) {
  const structuredRoute = embeddingRouteFor("structured-amendment")
  const documentRoute = embeddingRouteFor("document-backed-amendment-section")
  const structuredEmbedding = embeddingLiteral(embedding, structuredRoute.dimensions)
  const documentEmbedding = embeddingLiteral(embedding, documentRoute.dimensions)
  const candidateWindow = Math.min(Math.max(limit * 10, 100), 250)

  const sectionCandidates = database.$with("amendment_section_semantic_candidates").as(
    database
      .select({
        distance: sql<number>`${documentSectionEmbeddings.embedding} <=> ${documentEmbedding}`.as("distance"),
        documentId: billDocuments.id,
        sectionId: documentSectionEmbeddings.sectionId,
        snippet: sql<string>`left(${documentSections.text}, 500)`.as("snippet")
      })
      .from(documentSectionEmbeddings)
      .innerJoin(documentSections, eq(documentSections.id, documentSectionEmbeddings.sectionId))
      .innerJoin(billDocuments, eq(billDocuments.id, documentSections.documentId))
      .innerJoin(bills, eq(bills.id, billDocuments.billId))
      .where(
        and(
          sql`${documentSectionEmbeddings.documentClassification} = 'amendment' and ${documentSectionEmbeddings.model} = 'openai/text-embedding-3-small' and ${documentSectionEmbeddings.inputContract} = 'document-section-heading-text'`,
          documentSearchFilters(input)
        )
      )
      .orderBy(sql`${documentSectionEmbeddings.embedding} <=> ${documentEmbedding}`)
      .limit(candidateWindow)
  )

  const documentCandidates = database.$with("amendment_document_semantic_candidates").as(
    database
      .select({
        distance: sectionCandidates.distance,
        documentId: sectionCandidates.documentId,
        rowNumber:
          sql<number>`row_number() over (partition by ${sectionCandidates.documentId} order by ${sectionCandidates.distance}, ${sectionCandidates.sectionId} asc)`.as(
            "row_number"
          ),
        snippet: sectionCandidates.snippet
      })
      .from(sectionCandidates)
  )

  const structuredQuery = database
    .select({
      amendment: amendments,
      score: sql<number>`1 - (${amendmentEmbeddings.embedding} <=> ${structuredEmbedding})`
    })
    .from(amendmentEmbeddings)
    .innerJoin(amendments, eq(amendments.id, amendmentEmbeddings.amendmentId))
    .where(
      and(
        isNotNull(amendments.billId),
        structuredSearchFilters(input),
        eq(amendmentEmbeddings.model, structuredRoute.model),
        eq(amendmentEmbeddings.inputContract, structuredRoute.embeddingInputContract)
      )
    )
    .orderBy(sql`${amendmentEmbeddings.embedding} <=> ${structuredEmbedding}`, asc(amendments.id))
    .limit(limit)

  const documentQuery = database
    .with(sectionCandidates, documentCandidates)
    .select({
      bill: { jurisdictionId: bills.jurisdictionId },
      distance: documentCandidates.distance,
      document: amendmentSearchDocumentColumns,
      snippet: documentCandidates.snippet
    })
    .from(documentCandidates)
    .innerJoin(billDocuments, eq(billDocuments.id, documentCandidates.documentId))
    .innerJoin(bills, eq(bills.id, billDocuments.billId))
    .where(eq(documentCandidates.rowNumber, 1))
    .orderBy(asc(documentCandidates.distance), asc(documentCandidates.documentId))
    .limit(limit)

  return { documentQuery, structuredQuery }
}

async function semanticAmendmentCandidates(
  database: LegislationDatabase,
  input: ApiAmendmentSearchInput,
  embedding: number[],
  limit: number
): Promise<Array<AmendmentSearchCandidate[]>> {
  const { documentQuery, structuredQuery } = buildSemanticAmendmentCandidateQueries(database, input, embedding, limit)

  const [structuredRows, documentRows] = await Promise.all([
    input.recordTypes?.includes("document") ? Promise.resolve([]) : structuredQuery,
    input.recordTypes?.includes("structured") || input.sponsorPersonIds !== undefined || input.statuses !== undefined
      ? Promise.resolve([])
      : documentQuery
  ])

  return [
    structuredRows.map(({ amendment, score }) => ({
      amendment,
      lexicalScore: null,
      matchedFields: ["semantic"] as const,
      recordType: "structured" as const,
      rerankScore: null,
      score: semanticSimilarity(score),
      semanticScore: semanticSimilarity(score),
      snippet: null
    })),
    documentRows.map(({ bill, distance, document, snippet }) => ({
      document,
      jurisdictionId: bill.jurisdictionId,
      lexicalScore: null,
      matchedFields: ["semantic"] as const,
      recordType: "document" as const,
      rerankScore: null,
      score: semanticSimilarity(1 - distance),
      semanticScore: semanticSimilarity(1 - distance),
      snippet
    }))
  ]
}

function structuredMatchedFields(identifierMatches: boolean, metadataMatches: boolean) {
  const fields = [
    ...(identifierMatches ? (["identifier"] as const) : []),
    ...(metadataMatches ? (["metadata"] as const) : [])
  ]

  if (fields.length === 0) {
    throw new LegislationError("unprocessable", "Structured lexical amendment search has no matched field")
  }

  return fields
}

function documentMatchedFields(identifierMatches: boolean, textMatches: boolean) {
  const fields = [...(identifierMatches ? (["identifier"] as const) : []), ...(textMatches ? (["text"] as const) : [])]

  if (fields.length === 0) {
    throw new LegislationError("unprocessable", "Document lexical amendment search has no matched field")
  }

  return fields
}

function finiteSearchScore(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new LegislationError("unprocessable", "Lexical amendment search returned an invalid rank")
  }

  return value
}

function semanticSimilarity(value: number): number {
  if (!Number.isFinite(value)) {
    throw new LegislationError("unprocessable", "Semantic amendment search returned an invalid similarity")
  }

  return Math.max(0, Math.min(1, value))
}

export function amendmentSearchPageState(
  candidateCount: number,
  offset: number,
  limit: number,
  candidateCapReached: boolean
) {
  const hasKnownRemaining = candidateCount > offset + limit

  return {
    nextOffset: hasKnownRemaining ? offset + limit : undefined,
    truncated: hasKnownRemaining || candidateCapReached
  }
}

function structuredSearchFilters(input: ApiAmendmentSearchInput) {
  return and(
    input.billIds === undefined ? undefined : inArray(amendments.billId, input.billIds),
    input.jurisdictionIds === undefined ? undefined : inArray(amendments.jurisdictionId, input.jurisdictionIds),
    input.sessionIds === undefined ? undefined : inArray(amendments.sessionId, input.sessionIds),
    input.sponsorPersonIds === undefined ? undefined : inArray(amendments.sponsorPersonId, input.sponsorPersonIds),
    input.statuses === undefined ? undefined : inArray(amendments.status, input.statuses),
    input.submittedFrom === undefined ? undefined : gte(amendments.submittedDate, input.submittedFrom),
    input.submittedTo === undefined ? undefined : lte(amendments.submittedDate, input.submittedTo),
    input.updatedFrom === undefined ? undefined : gte(amendments.updatedAt, input.updatedFrom),
    input.updatedTo === undefined ? undefined : lte(amendments.updatedAt, input.updatedTo),
    input.updatedToExclusive === undefined ? undefined : sql`${amendments.updatedAt} < ${input.updatedToExclusive}`
  )
}

function documentSearchFilters(input: ApiAmendmentSearchInput) {
  return and(
    eq(billDocuments.classification, "amendment"),
    eq(billDocuments.processingStatus, "processed"),
    input.billIds === undefined ? undefined : inArray(billDocuments.billId, input.billIds),
    input.jurisdictionIds === undefined ? undefined : inArray(bills.jurisdictionId, input.jurisdictionIds),
    input.sessionIds === undefined ? undefined : inArray(bills.sessionId, input.sessionIds),
    input.submittedFrom === undefined ? undefined : gte(billDocuments.documentDate, input.submittedFrom),
    input.submittedTo === undefined ? undefined : lte(billDocuments.documentDate, input.submittedTo),
    input.updatedFrom === undefined ? undefined : gte(billDocuments.updatedAt, input.updatedFrom),
    input.updatedTo === undefined ? undefined : lte(billDocuments.updatedAt, input.updatedTo),
    input.updatedToExclusive === undefined ? undefined : sql`${billDocuments.updatedAt} < ${input.updatedToExclusive}`
  )
}

export interface BillLookup {
  childCursor?: string
  childLimit?: number
  id: string
}

export interface VersionComparisonInput {
  billId: string
  documentIds: [string, string]
  cursor?: string
  limit?: number
}

export interface EntityLookup {
  cursor?: string
  id: string
  limit?: number
}

export interface MembershipLookup {
  cursor?: string
  from?: string
  to?: string
  isCurrent?: boolean
  limit?: number
  organizationId?: string
  personId?: string
}

export interface PersonSearchInput {
  cursor?: string
  isActive?: boolean
  jurisdictionId?: string
  limit?: number
  organizationId?: string
  query?: string
}

export interface OrganizationSearchInput {
  classification?: string
  cursor?: string
  isActive?: boolean
  jurisdictionId?: string
  limit?: number
  parentOrganizationId?: string
  query?: string
}

export interface EventSearchInput {
  query?: string
  classification?: string[]
  cursor?: string
  from?: Date
  jurisdictionId?: string
  limit?: number
  organizationId?: string
  sort?: "starts-asc" | "starts-desc" | "updated-desc"
  status?: string[]
  to?: Date
}

type BillBrowseOrderColumns = {
  id: SQLWrapper
  identifier: SQLWrapper
  introducedAt: SQLWrapper
  sourceUpdatedAt: SQLWrapper
  updatedAt: SQLWrapper
}

type BillBrowseFilterColumns = BillBrowseOrderColumns & {
  classification: SQLWrapper
  jurisdictionId: SQLWrapper
  sessionId: SQLWrapper
  status: SQLWrapper
  subjects: SQLWrapper
}

type BillBrowseNonLatestSort = Exclude<NonNullable<BillBrowseInput["sort"]>, "latest-action-desc">

function billBrowseOrder(
  sort: BillBrowseInput["sort"],
  latestActionAt: SQLWrapper,
  billTable: BillBrowseOrderColumns
): SQL[] {
  switch (sort) {
    case "identifier-asc":
      return [asc(billTable.identifier), asc(billTable.id)]
    case "introduced-desc":
      return [desc(billTable.introducedAt), asc(billTable.id)]
    case "updated-desc":
      return [desc(billTable.updatedAt), asc(billTable.id)]
    case undefined:
    case "latest-action-desc":
      return [
        desc(sql`coalesce(${latestActionAt}, ${billTable.sourceUpdatedAt}, ${billTable.updatedAt})`),
        asc(billTable.id)
      ]
  }
}

function billBrowseNonLatestOrder(sort: BillBrowseNonLatestSort, billTable: BillBrowseOrderColumns): SQL[] {
  switch (sort) {
    case "identifier-asc":
      return [asc(billTable.identifier), asc(billTable.id)]
    case "introduced-desc":
      return [desc(billTable.introducedAt), asc(billTable.id)]
    case "updated-desc":
      return [desc(billTable.updatedAt), asc(billTable.id)]
  }
}

function eventSearchOrder(sort: EventSearchInput["sort"]): SQL[] {
  switch (sort) {
    case "starts-desc":
      return [desc(legislativeEvents.startAt), asc(legislativeEvents.id)]
    case "updated-desc":
      return [desc(legislativeEvents.updatedAt), asc(legislativeEvents.id)]
    case undefined:
    case "starts-asc":
      return [asc(legislativeEvents.startAt), asc(legislativeEvents.id)]
  }
}

function canonicalCommitteeSource() {
  return sql`case when ${organizations.jurisdictionId} = 'jurisdiction:us' and ${organizations.classification} in ('committee', 'subcommittee') then ${organizations.sourceProvider} = 'govinfo' else true end`
}

export interface VoteSearchInput extends VoteDateRange {
  query?: string
  billId?: string
  cursor?: string
  limit?: number
  organizationId?: string
  personId?: string
}

export interface AmendmentSearchInput {
  billId?: string
  cursor?: string
  jurisdictionId?: string
  limit?: number
  mode?: "hybrid" | "lexical" | "semantic"
  query?: string
  sponsorPersonId?: string
}

export type DocumentBackedAmendment = {
  billId: string
  createdAt: Date
  documentId: string
  id: string
  jurisdictionId: string
  printedIdentifier: string
  recordType: "document"
  sourceUpdatedAt: Date | null
  sourceUrl: string
  submittedDate: null | string
  title: string
  updatedAt: Date
}

type AmendmentSearchItem =
  | (DocumentBackedAmendment & { distance?: number; score?: number })
  | (typeof amendments.$inferSelect & { distance?: number; recordType: "structured"; score?: number })

type AmendmentSearchResult = {
  items: AmendmentSearchItem[]
  nextCursor?: string
  search?: Readonly<{
    isReranked: false
    models: readonly Readonly<{ model: string; purpose: "embedding" }>[]
  }>
  truncated: boolean
  warnings: string[]
}

export function documentBackedAmendmentId(documentId: string): string {
  return `${DOCUMENT_AMENDMENT_ID_PREFIX}${documentId}`
}

function documentIdFromAmendmentId(amendmentId: string): string | undefined {
  return amendmentId.startsWith(DOCUMENT_AMENDMENT_ID_PREFIX)
    ? amendmentId.slice(DOCUMENT_AMENDMENT_ID_PREFIX.length)
    : undefined
}

export function projectDocumentBackedAmendment(
  document: typeof billDocuments.$inferSelect,
  jurisdictionId: string
): DocumentBackedAmendment {
  return {
    billId: document.billId,
    createdAt: document.createdAt,
    documentId: document.id,
    id: documentBackedAmendmentId(document.id),
    jurisdictionId,
    printedIdentifier: document.title,
    recordType: "document",
    sourceUpdatedAt: null,
    sourceUrl: document.sourceUrl,
    submittedDate: document.documentDate,
    title: document.title,
    updatedAt: document.updatedAt
  }
}

function amendmentSortKey(amendment: {
  id: string
  recordType: "document" | "structured"
  submittedDate?: null | string
}) {
  return `${amendment.submittedDate ?? ""}\u0000${amendment.id}`
}

export interface SupportingMaterialSearchInput {
  amendmentId?: string
  amendmentIds?: readonly string[]
  billId?: string
  billIds?: readonly string[]
  classification?: string
  classifications?: readonly string[]
  cursor?: string
  documentFrom?: string
  documentTo?: string
  eventId?: string
  eventIds?: readonly string[]
  jurisdictionId?: string
  jurisdictionIds?: readonly string[]
  limit?: number
  mode?: "hybrid" | "lexical" | "semantic"
  organizationId?: string
  organizationIds?: readonly string[]
  processingStatus?: "failed" | "pending" | "processed" | "processing" | "unsupported"
  query?: string
  sessionIds?: readonly string[]
  sort?: "document-desc" | "title-asc" | "updated-desc"
  updatedFrom?: Date
  updatedTo?: Date
  updatedToExclusive?: Date
}

const { text: _supportingMaterialText, ...supportingMaterialSummaryColumns } = getTableColumns(supportingMaterials)

type SupportingMaterialSummary = Omit<typeof supportingMaterials.$inferSelect, "text">

type SupportingMaterialLexicalEvidence = {
  lexicalScore: number
  matchedFields: readonly ("sectionText" | "title")[]
  section: typeof supportingMaterialSections.$inferSelect
  snippet: string | null
}

type SupportingMaterialRanked = SupportingMaterialSummary & {
  distance?: number
  lexicalEvidence?: SupportingMaterialLexicalEvidence
  score?: number
  semanticSectionId?: string
}

export type SupportingMaterialRead = SupportingMaterialRanked & {
  amendmentIds: string[]
  billIds: string[]
  meetingIds: string[]
  organizationIds: string[]
}

type SupportingMaterialSearchResult = {
  items: SupportingMaterialRead[]
  nextCursor?: string
  search?: Readonly<{
    isReranked: false
    models: readonly Readonly<{ model: string; purpose: "embedding" }>[]
  }>
  truncated: boolean
  warnings: string[]
}

export type SupportingMaterialSearchHitRead = SupportingMaterialRead & {
  lexicalScore: number | null
  matchedFields: readonly ("sectionText" | "semantic" | "title")[]
  rerankScore: null
  score: number
  section: typeof supportingMaterialSections.$inferSelect
  semanticScore: number | null
  snippet: string | null
}

export interface SupportingMaterialSearchHitResult {
  items: SupportingMaterialSearchHitRead[]
  nextCursor?: string
  search: Readonly<{
    isReranked: false
    models: readonly Readonly<{ model: string; purpose: "embedding" }>[]
  }>
  truncated: boolean
  warnings: string[]
}

function supportingMaterialFilterValues(
  values: readonly string[] | undefined,
  value: string | undefined
): readonly string[] | undefined {
  if (values !== undefined) {
    return values
  }

  return value === undefined ? undefined : [value]
}

function supportingMaterialFilter(
  values: readonly string[] | undefined,
  value: string | undefined,
  single: (item: string) => SQL,
  multiple: (items: readonly string[]) => SQL
): SQL | undefined {
  if (values !== undefined) {
    return multiple(values)
  }

  if (value !== undefined) {
    return single(value)
  }

  return undefined
}

function supportingMaterialSearchScore(
  mode: "hybrid" | "lexical" | "semantic",
  lexicalScore: number | null,
  semanticScore: number | null,
  hybridScore: number | undefined
): number | null | undefined {
  switch (mode) {
    case "lexical":
      return lexicalScore
    case "semantic":
      return semanticScore
    case "hybrid":
      return hybridScore
  }
}

function supportingMaterialOrder(sort: SupportingMaterialSearchInput["sort"]): SQL[] {
  switch (sort) {
    case "title-asc":
      return [asc(supportingMaterials.title), asc(supportingMaterials.id)]
    case "updated-desc":
      return [desc(supportingMaterials.updatedAt), asc(supportingMaterials.id)]
    case undefined:
    case "document-desc":
      return [desc(supportingMaterials.documentDate), asc(supportingMaterials.id)]
  }
}

export function buildSupportingMaterialCollectionQuery(
  database: LegislationDatabase,
  input: SupportingMaterialSearchInput,
  limit: number,
  offset: number
) {
  const linkScope = supportingMaterialCollectionLinkScope(input)
  const scope = supportingMaterialCollectionScope(input)

  if (linkScope === undefined) {
    return database
      .select({ material: supportingMaterialSummaryColumns })
      .from(supportingMaterials)
      .where(scope)
      .orderBy(...supportingMaterialOrder(input.sort))
      .limit(limit + 1)
      .offset(offset)
  }

  return database
    .selectDistinct({ material: supportingMaterialSummaryColumns })
    .from(supportingMaterials)
    .leftJoin(supportingMaterialLinks, eq(supportingMaterialLinks.materialId, supportingMaterials.id))
    .where(and(scope, linkScope))
    .orderBy(...supportingMaterialOrder(input.sort))
    .limit(limit + 1)
    .offset(offset)
}

function supportingMaterialCollectionScope(input: SupportingMaterialSearchInput): SQL | undefined {
  return and(
    supportingMaterialFilter(
      input.jurisdictionIds,
      input.jurisdictionId,
      (value) => eq(supportingMaterials.jurisdictionId, value),
      (values) => inArray(supportingMaterials.jurisdictionId, values)
    ),
    supportingMaterialFilter(
      input.classifications,
      input.classification,
      (value) => eq(supportingMaterials.classification, value),
      (values) => inArray(supportingMaterials.classification, values)
    ),
    input.documentFrom === undefined ? undefined : gte(supportingMaterials.documentDate, input.documentFrom),
    input.documentTo === undefined ? undefined : lte(supportingMaterials.documentDate, input.documentTo),
    input.processingStatus === undefined ? undefined : eq(supportingMaterials.processingStatus, input.processingStatus),
    input.query === undefined
      ? undefined
      : sql`(to_tsvector('english', ${supportingMaterials.title}) @@ websearch_to_tsquery('english', ${input.query}) or exists (
          select 1 from ${supportingMaterialSections}
          where ${supportingMaterialSections.materialId} = ${supportingMaterials.id}
            and ${supportingMaterialSections.searchVector} @@ websearch_to_tsquery('english', ${input.query})
        ))`
  )
}

function supportingMaterialCollectionLinkScope(input: SupportingMaterialSearchInput): SQL | undefined {
  return and(
    supportingMaterialFilter(
      input.billIds,
      input.billId,
      (value) => eq(supportingMaterialLinks.billId, value),
      (values) => inArray(supportingMaterialLinks.billId, values)
    ),
    supportingMaterialFilter(
      input.amendmentIds,
      input.amendmentId,
      (value) => eq(supportingMaterialLinks.amendmentId, value),
      (values) => inArray(supportingMaterialLinks.amendmentId, values)
    ),
    supportingMaterialFilter(
      input.eventIds,
      input.eventId,
      (value) => eq(supportingMaterialLinks.eventId, value),
      (values) => inArray(supportingMaterialLinks.eventId, values)
    ),
    supportingMaterialFilter(
      input.organizationIds,
      input.organizationId,
      (value) => eq(supportingMaterialLinks.organizationId, value),
      (values) => inArray(supportingMaterialLinks.organizationId, values)
    )
  )
}

/**
 * Lexical material search deliberately has a bounded retrieval window. It
 * preserves title and section-text matches, but runs both candidate sources
 * under a short transaction-local deadline. The title source lacks a GIN
 * index, and a deadline is preferable to silently returning partial results
 * while index maintenance is in progress.
 */
export function lexicalSupportingMaterialCandidateLimit(limit: number, offset: number): number {
  return Math.min(
    Math.max(limit + offset + 1, embeddingQueryRouteFor("search_supporting_materials").candidateLimit),
    LEXICAL_SUPPORTING_MATERIAL_CANDIDATE_LIMIT
  )
}

export function lexicalSupportingMaterialCandidateWindowCapped(
  candidateLimit: number,
  titleCandidateCount: number,
  sectionCandidateCount: number
): boolean {
  return titleCandidateCount > candidateLimit || sectionCandidateCount > candidateLimit
}

export function lexicalSupportingMaterialPageState(
  offset: number,
  limit: number,
  rowCount: number,
  candidateWindowCapped: boolean
) {
  const pageLength = Math.min(rowCount, limit)
  const truncated = rowCount > limit || candidateWindowCapped
  const nextOffset = offset + pageLength

  return {
    nextCursor:
      rowCount > limit && pageLength > 0 && nextOffset < LEXICAL_SUPPORTING_MATERIAL_CANDIDATE_LIMIT
        ? encodeOffset(nextOffset)
        : undefined,
    truncated
  }
}

export function encodeSupportingMaterialSearchCursor(offset: number, input: SupportingMaterialSearchInput): string {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= LEXICAL_SUPPORTING_MATERIAL_CANDIDATE_LIMIT) {
    throw new RangeError("Supporting material search cursor offset is outside the bounded candidate window")
  }

  return Buffer.from(
    JSON.stringify({ binding: supportingMaterialSearchCursorBinding(input), offset, version: 1 }),
    "utf8"
  ).toString("base64url")
}

export function decodeSupportingMaterialSearchCursor(
  cursor: string | undefined,
  input: SupportingMaterialSearchInput
): number {
  if (cursor === undefined) {
    return 0
  }

  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))

    if (
      !isDataObject(value) ||
      value === null ||
      !("binding" in value) ||
      value.binding !== supportingMaterialSearchCursorBinding(input) ||
      !("offset" in value) ||
      !isNumber(value.offset) ||
      !Number.isSafeInteger(value.offset) ||
      value.offset < 0 ||
      value.offset >= LEXICAL_SUPPORTING_MATERIAL_CANDIDATE_LIMIT ||
      !("version" in value) ||
      value.version !== 1
    ) {
      throw new Error("invalid supporting material search cursor")
    }

    return value.offset
  } catch {
    throw new LegislationError("invalid_request", "Invalid supporting material search cursor")
  }
}

/**
 * Collection cursors bind the ordered material traversal to its complete
 * filter and sort scope. Unlike ranked search, collection traversal has no
 * bounded candidate window, so its offset is only constrained to a safe,
 * nonnegative integer.
 */
export function encodeSupportingMaterialCollectionCursor(offset: number, input: SupportingMaterialSearchInput): string {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new RangeError("Supporting material collection cursor offset must be a nonnegative safe integer")
  }

  return Buffer.from(
    JSON.stringify({ binding: supportingMaterialSearchCursorBinding(input), offset, version: 1 }),
    "utf8"
  ).toString("base64url")
}

export function decodeSupportingMaterialCollectionCursor(
  cursor: string | undefined,
  input: SupportingMaterialSearchInput
): number {
  if (cursor === undefined) {
    return 0
  }

  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))

    if (
      !isDataObject(value) ||
      value === null ||
      !("binding" in value) ||
      value.binding !== supportingMaterialSearchCursorBinding(input) ||
      !("offset" in value) ||
      !isNumber(value.offset) ||
      !Number.isSafeInteger(value.offset) ||
      value.offset < 0 ||
      !("version" in value) ||
      value.version !== 1
    ) {
      throw new Error("invalid supporting material collection cursor")
    }

    return value.offset
  } catch {
    throw new LegislationError("invalid_request", "Invalid supporting material collection cursor")
  }
}

function supportingMaterialSearchCursorBinding(input: SupportingMaterialSearchInput): string {
  const value = {
    amendmentIds: supportingMaterialCursorValues(input.amendmentIds, input.amendmentId),
    billIds: supportingMaterialCursorValues(input.billIds, input.billId),
    classifications: supportingMaterialCursorValues(input.classifications, input.classification),
    documentFrom: input.documentFrom,
    documentTo: input.documentTo,
    eventIds: supportingMaterialCursorValues(input.eventIds, input.eventId),
    jurisdictionIds: supportingMaterialCursorValues(input.jurisdictionIds, input.jurisdictionId),
    mode: input.mode ?? "lexical",
    organizationIds: supportingMaterialCursorValues(input.organizationIds, input.organizationId),
    processingStatus: input.processingStatus,
    query: input.query?.trim(),
    sessionIds: sortedCursorValues(input.sessionIds),
    sort: input.sort,
    updatedFrom: input.updatedFrom?.toISOString(),
    updatedTo: input.updatedTo?.toISOString(),
    updatedToExclusive: input.updatedToExclusive?.toISOString()
  }

  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("base64url")
}

function supportingMaterialCursorValues(
  values: readonly string[] | undefined,
  value: string | undefined
): readonly string[] | undefined {
  const combined = supportingMaterialFilterValues(values, value)

  return combined === undefined ? undefined : [...new Set(combined)].sort()
}

function supportingMaterialLexicalLinkFilter(input: SupportingMaterialSearchInput): SQL | undefined {
  const billIds = supportingMaterialFilterValues(input.billIds, input.billId)
  const amendmentIds = supportingMaterialFilterValues(input.amendmentIds, input.amendmentId)
  const eventIds = supportingMaterialFilterValues(input.eventIds, input.eventId)
  const organizationIds = supportingMaterialFilterValues(input.organizationIds, input.organizationId)

  if (
    billIds === undefined &&
    amendmentIds === undefined &&
    eventIds === undefined &&
    organizationIds === undefined &&
    input.sessionIds === undefined
  ) {
    return undefined
  }

  const linkPredicates =
    and(
      billIds === undefined ? undefined : inArray(supportingMaterialLinks.billId, billIds),
      amendmentIds === undefined ? undefined : inArray(supportingMaterialLinks.amendmentId, amendmentIds),
      eventIds === undefined ? undefined : inArray(supportingMaterialLinks.eventId, eventIds),
      organizationIds === undefined ? undefined : inArray(supportingMaterialLinks.organizationId, organizationIds)
    ) ?? sql`true`

  if (input.sessionIds === undefined) {
    return sql`exists (
      select 1
      from ${supportingMaterialLinks}
      where ${supportingMaterialLinks.materialId} = ${supportingMaterials.id}
        and ${linkPredicates}
    )`
  }

  return sql`exists (
    select 1
    from ${supportingMaterialLinks}
    inner join ${bills} on ${bills.id} = ${supportingMaterialLinks.billId}
    where ${supportingMaterialLinks.materialId} = ${supportingMaterials.id}
      and ${linkPredicates}
      and ${inArray(bills.sessionId, input.sessionIds)}
  )`
}

function supportingMaterialLexicalScope(input: SupportingMaterialSearchInput): SQL | undefined {
  return and(
    supportingMaterialFilter(
      input.jurisdictionIds,
      input.jurisdictionId,
      (value) => eq(supportingMaterials.jurisdictionId, value),
      (values) => inArray(supportingMaterials.jurisdictionId, values)
    ),
    supportingMaterialFilter(
      input.classifications,
      input.classification,
      (value) => eq(supportingMaterials.classification, value),
      (values) => inArray(supportingMaterials.classification, values)
    ),
    supportingMaterialLexicalLinkFilter(input),
    input.documentFrom === undefined ? undefined : gte(supportingMaterials.documentDate, input.documentFrom),
    input.documentTo === undefined ? undefined : lte(supportingMaterials.documentDate, input.documentTo),
    input.updatedFrom === undefined ? undefined : gte(supportingMaterials.updatedAt, input.updatedFrom),
    input.updatedTo === undefined ? undefined : lte(supportingMaterials.updatedAt, input.updatedTo),
    input.updatedToExclusive === undefined
      ? undefined
      : sql`${supportingMaterials.updatedAt} < ${input.updatedToExclusive}`,
    input.processingStatus === undefined ? undefined : eq(supportingMaterials.processingStatus, input.processingStatus)
  )
}

interface LexicalSupportingMaterialCandidate {
  [key: string]: JsonValue | undefined
  candidateWindowCapped: boolean
  id: string
  lexicalScore: number
  matchedSectionId: null | string
  sectionId: string
  sectionScore: null | number
  snippet: null | string
  titleScore: null | number
}

/**
 * Retrieve fixed, bounded title and section candidate windows before
 * material-level ranking. A fixed source window is required because expanding
 * a pre-rank sample with each cursor can introduce newly sampled materials
 * ahead of rows already returned on earlier pages. Section candidates are
 * sampled deterministically by section ID, then the retained section sample is
 * ranked so the returned best-section evidence is exact within that declared
 * sample. This avoids ranking the complete corpus for common-term searches
 * while making a capped sample explicit through `truncated`. Section headlines
 * are calculated only after the final rank window is selected because headline
 * generation scans text. Both candidate sources must complete: a timeout is
 * surfaced as dependency_unavailable instead of returning title or section
 * matches selectively.
 */
export function buildLexicalSupportingMaterialCandidateQuery(
  input: SupportingMaterialSearchInput,
  query: string,
  limit: number,
  offset: number
): SQL {
  const searchQuery = sql`websearch_to_tsquery('english', ${query})`
  const titleRank = sql<number>`ts_rank_cd(to_tsvector('english', ${supportingMaterials.title}), ${searchQuery})`
  const titleMatches = sql`to_tsvector('english', ${supportingMaterials.title}) @@ ${searchQuery}`
  const sectionRank = sql<number>`ts_rank_cd(${supportingMaterialSections.searchVector}, ${searchQuery})`
  const sectionMatches = sql`${supportingMaterialSections.searchVector} @@ ${searchQuery}`
  const scope = supportingMaterialLexicalScope(input)
  const titleScope = scope ?? sql`true`
  const hasBillScope = (supportingMaterialFilterValues(input.billIds, input.billId)?.length ?? 0) > 0

  const scopedMaterials = hasBillScope
    ? sql`scoped_materials as materialized (select ${supportingMaterials.id} as id from ${supportingMaterials} where ${titleScope}),`
    : sql``

  const sectionMaterialJoin =
    scope === undefined
      ? sql``
      : sql`inner join ${supportingMaterials} on ${supportingMaterials.id} = ${supportingMaterialSections.materialId}`

  const sectionScope = scope ?? sql`true`
  const candidateLimit = lexicalSupportingMaterialCandidateLimit(limit, offset)
  const sourceCandidateLimit = LEXICAL_SUPPORTING_MATERIAL_CANDIDATE_LIMIT
  const sourceCandidateProbeLimit = sourceCandidateLimit + 1

  const sectionProbe = hasBillScope
    ? sql`select matched.material_id, matched.section_id
        from scoped_materials
        cross join lateral (
          select ${supportingMaterialSections.materialId} as material_id, ${supportingMaterialSections.id} as section_id
          from ${supportingMaterialSections}
          where ${supportingMaterialSections.materialId} = scoped_materials.id and ${sectionMatches}
          offset 0
        ) matched
        order by matched.section_id asc
        limit ${sourceCandidateProbeLimit}`
    : sql`select ${supportingMaterialSections.materialId} as material_id, ${supportingMaterialSections.id} as section_id
        from ${supportingMaterialSections}
        ${sectionMaterialJoin}
        where ${sectionMatches} and ${sectionScope}
        order by ${supportingMaterialSections.id} asc
        limit ${sourceCandidateProbeLimit}`

  return sql`
    with ${scopedMaterials} title_candidate_probe as (
      select
        ${supportingMaterials.id} as material_id,
        ${titleRank} as title_score
      from ${supportingMaterials}
      where ${titleMatches} and ${titleScope}
      order by ${titleRank} desc, ${supportingMaterials.id} asc
      limit ${sourceCandidateProbeLimit}
    ),
    title_candidates as (
      select material_id, title_score
      from title_candidate_probe
      order by title_score desc, material_id asc
      limit ${sourceCandidateLimit}
    ),
    section_match_probe as materialized (
      ${sectionProbe}
    ),
    section_match_sample as materialized (
      select material_id, section_id
      from section_match_probe
      order by section_id asc
      limit ${sourceCandidateLimit}
    ),
    section_candidate_materials as materialized (
      select material_id
      from section_match_sample
      group by material_id
      order by material_id asc
    ),
    candidate_materials as materialized (
      select material_id from title_candidates
      union
      select material_id from section_candidate_materials
    ),
    candidate_title_scores as (
      select
        ${supportingMaterials.id} as material_id,
        ${titleRank} as title_score
      from ${supportingMaterials}
      inner join candidate_materials
        on candidate_materials.material_id = ${supportingMaterials.id}
      where ${titleMatches}
    ),
    section_ranked_matches as (
      select
        ${supportingMaterialSections.materialId} as material_id,
        ${supportingMaterialSections.id} as section_id,
        ${sectionRank} as section_score
      from section_match_sample
      inner join ${supportingMaterialSections}
        on ${supportingMaterialSections.id} = section_match_sample.section_id
    ),
    section_best_matches as (
      select distinct on (material_id)
        material_id,
        section_id,
        section_score
      from section_ranked_matches
      order by material_id asc, section_score desc, section_id asc
    ),
    ranked_candidate_scores as (
      select
        candidate_materials.material_id,
        candidate_title_scores.title_score,
        section_best_matches.section_score,
        greatest(coalesce(candidate_title_scores.title_score, 0), coalesce(section_best_matches.section_score, 0)) as lexical_score,
        section_best_matches.section_id as matched_section_id
      from candidate_materials
      left join candidate_title_scores on candidate_title_scores.material_id = candidate_materials.material_id
      left join section_best_matches on section_best_matches.material_id = candidate_materials.material_id
    ),
    ranked_candidate_prefix as (
      select *
      from ranked_candidate_scores
      order by lexical_score desc, material_id asc
      limit ${candidateLimit}
    ),
    section_candidates as (
      select
        ranked_candidate_prefix.material_id,
        ts_headline(
          'english',
          ${supportingMaterialSections.text},
          ${searchQuery},
          'MaxFragments=2, MaxWords=35, MinWords=10'
        ) as section_snippet
      from ranked_candidate_prefix
      inner join ${supportingMaterialSections}
        on ${supportingMaterialSections.id} = ranked_candidate_prefix.matched_section_id
    ),
    candidate_window as (
      select
        (
          exists (select 1 from title_candidate_probe offset ${sourceCandidateLimit})
          or exists (select 1 from section_match_probe offset ${sourceCandidateLimit})
          or exists (select 1 from ranked_candidate_scores offset ${candidateLimit})
        ) as capped
    )
    select
      ranked_candidate_prefix.material_id as id,
      ranked_candidate_prefix.lexical_score as "lexicalScore",
      ranked_candidate_prefix.title_score as "titleScore",
      ranked_candidate_prefix.section_score as "sectionScore",
      ranked_candidate_prefix.matched_section_id as "matchedSectionId",
      coalesce(ranked_candidate_prefix.matched_section_id, fallback_section.id) as "sectionId",
      section_candidates.section_snippet as snippet,
      candidate_window.capped as "candidateWindowCapped"
    from ranked_candidate_prefix
    left join section_candidates on section_candidates.material_id = ranked_candidate_prefix.material_id
    left join lateral (
      select ${supportingMaterialSections.id}
      from ${supportingMaterialSections}
      where ${supportingMaterialSections.materialId} = ranked_candidate_prefix.material_id
      order by ${supportingMaterialSections.ordinal} asc, ${supportingMaterialSections.id} asc
      limit 1
    ) as fallback_section on true
    cross join candidate_window
    order by ranked_candidate_prefix.lexical_score desc, ranked_candidate_prefix.material_id asc
    limit ${limit + 1}
    offset ${offset}
  `
}

function materialLinkIds(
  links: readonly (typeof supportingMaterialLinks.$inferSelect)[],
  key: "amendmentId" | "billId" | "eventId" | "organizationId"
): string[] {
  return [...new Set(links.flatMap((link) => (link[key] === null ? [] : [link[key]])))].sort()
}

function isPostgresStatementTimeout(cause: unknown): boolean {
  return postgresErrorCode(cause) === "57014"
}

export interface ChangeSearchInput {
  billId?: string
  classification?: CanonicalChangeType
  changeType?: CanonicalChangeType
  cursor?: string
  jurisdictionId?: string
  limit?: number
  organizationId?: string
  personId?: string
  recordId?: string
  recordType?: string
  observedFrom?: Date
  observedTo?: Date
}

export interface JurisdictionSearchInput {
  classification?: string
  cursor?: string
  isActive?: boolean
  limit?: number
  query?: string
}

export interface SessionSearchInput {
  cursor?: string
  from?: string
  isActive?: boolean
  jurisdictionId?: string
  limit?: number
  to?: string
}

export interface BillBrowseInput {
  classification?: string[]
  cursor?: string
  identifier?: string
  introducedFrom?: string
  introducedTo?: string
  jurisdictionId?: string
  limit?: number
  organizationId?: string
  sessionId?: string
  sort?: "identifier-asc" | "introduced-desc" | "latest-action-desc" | "updated-desc"
  status?: string[]
  subject?: string[]
  sponsorPersonId?: string
  updatedFrom?: Date
}

function billBrowseFilters(input: BillBrowseInput, billTable: BillBrowseFilterColumns) {
  return and(
    input.jurisdictionId === undefined ? undefined : eq(billTable.jurisdictionId, input.jurisdictionId),
    input.sessionId === undefined ? undefined : eq(billTable.sessionId, input.sessionId),
    input.identifier === undefined ? undefined : sql`${billTable.identifier} ilike ${`${input.identifier}%`}`,
    input.classification === undefined ? undefined : arrayOverlaps(billTable.classification, input.classification),
    input.status === undefined ? undefined : inArray(billTable.status, input.status),
    input.subject === undefined ? undefined : arrayContains(billTable.subjects, input.subject),
    input.sponsorPersonId === undefined
      ? undefined
      : sql`exists (select 1 from ${billSponsors} where ${billSponsors.billId} = ${billTable.id} and ${billSponsors.personId} = ${input.sponsorPersonId})`,
    input.organizationId === undefined
      ? undefined
      : sql`exists (select 1 from ${billOrganizations} where ${billOrganizations.billId} = ${billTable.id} and ${billOrganizations.organizationId} = ${input.organizationId})`,
    input.introducedFrom === undefined ? undefined : gte(billTable.introducedAt, input.introducedFrom),
    input.introducedTo === undefined ? undefined : lte(billTable.introducedAt, input.introducedTo),
    input.updatedFrom === undefined ? undefined : gte(billTable.updatedAt, input.updatedFrom)
  )
}

export function buildBillBrowseQuery(
  database: LegislationDatabase,
  input: BillBrowseInput,
  limit: number,
  offset: number
) {
  if (input.sort !== undefined && input.sort !== "latest-action-desc") {
    return buildPageFirstBillBrowseQuery(database, input, input.sort, limit, offset)
  }

  return buildLatestActionBillBrowseQuery(database, input, limit, offset)
}

function buildLatestActionBillBrowseQuery(
  database: LegislationDatabase,
  input: BillBrowseInput,
  limit: number,
  offset: number
) {
  const browseBill = alias(bills, "browse_bill")
  const billActionPredicate = eq(billActions.billId, browseBill.id)

  const latestActions = database
    .select({
      latestActionAt: sql<Date | null>`max(${billActionTimestamp()})`
        .mapWith(billActions.actionAt)
        .as("latest_action_at")
    })
    .from(billActions)
    .where(billActionPredicate)
    .as("latest_actions")

  return database
    .select({
      bill: browseBill,
      latestActionAt: latestActions.latestActionAt
    })
    .from(browseBill)
    .leftJoinLateral(latestActions, sql`true`)
    .where(billBrowseFilters(input, browseBill))
    .orderBy(...billBrowseOrder(input.sort, latestActions.latestActionAt, browseBill))
    .limit(limit + 1)
    .offset(offset)
}

function buildPageFirstBillBrowseQuery(
  database: LegislationDatabase,
  input: BillBrowseInput,
  sort: BillBrowseNonLatestSort,
  limit: number,
  offset: number
) {
  const browseBill = alias(bills, "browse_bill")

  const billPage = database
    .select({ id: browseBill.id })
    .from(browseBill)
    .where(billBrowseFilters(input, browseBill))
    .orderBy(...billBrowseNonLatestOrder(sort, browseBill))
    .limit(limit + 1)
    .offset(offset)
    .as("bill_page")

  const latestActions = database
    .select({
      latestActionAt: sql<Date | null>`max(${billActionTimestamp()})`
        .mapWith(billActions.actionAt)
        .as("latest_action_at")
    })
    .from(billActions)
    .where(eq(billActions.billId, bills.id))
    .as("latest_actions")

  return database
    .select({
      bill: bills,
      latestActionAt: latestActions.latestActionAt
    })
    .from(billPage)
    .innerJoin(bills, eq(billPage.id, bills.id))
    .leftJoinLateral(latestActions, sql`true`)
    .orderBy(...billBrowseNonLatestOrder(sort, bills))
}

export function encodeBillBrowseCursor(offset: number, input: BillBrowseInput): string {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new RangeError("Bill browse cursor offset must be a nonnegative safe integer")
  }

  return Buffer.from(JSON.stringify({ binding: billBrowseCursorBinding(input), offset, version: 1 }), "utf8").toString(
    "base64url"
  )
}

export function decodeBillBrowseCursor(cursor: string | undefined, input: BillBrowseInput): number {
  if (cursor === undefined) {
    return 0
  }

  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))

    if (
      !isDataObject(value) ||
      value === null ||
      !("binding" in value) ||
      value.binding !== billBrowseCursorBinding(input) ||
      !("offset" in value) ||
      !isNumber(value.offset) ||
      !Number.isSafeInteger(value.offset) ||
      value.offset < 0 ||
      !("version" in value) ||
      value.version !== 1
    ) {
      throw new Error("invalid bill browse cursor")
    }

    return value.offset
  } catch {
    throw new LegislationError("invalid_request", "Invalid bill browse pagination cursor")
  }
}

function billBrowseCursorBinding(input: BillBrowseInput): string {
  const value = {
    classification: sortedCursorValues(input.classification),
    identifier: input.identifier,
    introducedFrom: input.introducedFrom,
    introducedTo: input.introducedTo,
    jurisdictionId: input.jurisdictionId,
    organizationId: input.organizationId,
    sessionId: input.sessionId,
    sort: input.sort,
    sponsorPersonId: input.sponsorPersonId,
    status: sortedCursorValues(input.status),
    subject: sortedCursorValues(input.subject),
    updatedFrom: input.updatedFrom?.toISOString()
  }

  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("base64url")
}

function sortedCursorValues(values: readonly string[] | undefined): readonly string[] | undefined {
  return values === undefined ? undefined : [...new Set(values)].sort()
}

export interface DocumentSectionLookup {
  cursor?: string
  documentId: string
  limit?: number
}

export interface SupportingMaterialSectionLookup {
  materialId: string
  sectionId: string
}

type FusedBillResult = BillSearchCandidate

export function billSearchExecution(embeddingModel: string, rerankModel: string, rerankedCandidateCount: number) {
  if (!Number.isSafeInteger(rerankedCandidateCount) || rerankedCandidateCount < 0) {
    throw new Error("Reranked candidate count must be a nonnegative safe integer")
  }

  return rerankedCandidateCount === 0
    ? { isReranked: false, models: [{ model: embeddingModel, purpose: "embedding" as const }] }
    : {
        isReranked: true,
        models: [
          { model: embeddingModel, purpose: "embedding" as const },
          { model: rerankModel, purpose: "reranking" as const }
        ]
      }
}

function passageSearchExecution(embeddingModel: string, rerankModel: string, rerankedCandidateCount: number) {
  return billSearchExecution(embeddingModel, rerankModel, rerankedCandidateCount)
}

function passageSearchPage<T extends { rerankScore: number | null; score: number }>(
  candidates: readonly T[],
  limit: number,
  offset: number,
  input: PassageSearchInput,
  capped: boolean
) {
  const window = candidates.slice(offset, offset + limit)
  const hasMore = candidates.length > offset + limit

  return {
    items: window.map((candidate) => ({ ...candidate, score: candidate.rerankScore ?? candidate.score })),
    nextCursor: hasMore ? encodePassageSearchCursor(offset + limit, input) : undefined,
    truncated: capped || hasMore
  }
}

function encodeOffset(offset: number): string {
  return Buffer.from(JSON.stringify({ offset })).toString("base64url")
}

function decodeOffset(cursor: string | undefined): number {
  if (cursor === undefined) {
    return 0
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))

    if (
      !isDataObject(parsed) ||
      parsed === null ||
      !("offset" in parsed) ||
      !isNumber(parsed.offset) ||
      !Number.isSafeInteger(parsed.offset) ||
      parsed.offset < 0
    ) {
      throw new Error("invalid")
    }

    return parsed.offset
  } catch {
    throw new LegislationError("invalid_request", "Invalid pagination cursor")
  }
}

function encodeChangeCursor(value: { id: string; observedAt: Date }): string {
  return Buffer.from(JSON.stringify({ id: value.id, observedAt: value.observedAt.toISOString() })).toString("base64url")
}

function decodeChangeCursor(cursor: string | undefined) {
  if (cursor === undefined) {
    return {}
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))

    if (
      !isDataObject(parsed) ||
      parsed === null ||
      !("id" in parsed) ||
      !isString(parsed.id) ||
      !("observedAt" in parsed) ||
      !isString(parsed.observedAt)
    ) {
      throw new Error("invalid")
    }

    const observedAt = new Date(parsed.observedAt)

    if (Number.isNaN(observedAt.getTime())) {
      throw new Error("invalid")
    }

    return { id: parsed.id, observedAt }
  } catch {
    throw new LegislationError("invalid_request", "Invalid change pagination cursor")
  }
}

export class LegislationQueryService {
  async describeAnalytics(datasets?: string[]) {
    return describeAnalytics(datasets)
  }
  async analyzeLegislation(input: AnalyticsQuery) {
    return await analyzeLegislation(this.#database, input, createAnalyticsTelemetry())
  }

  async readRecordCollection(input: RecordCollectionInput) {
    return await readRecordCollection(this.#database, input)
  }
  async resolveRecord(input: RecordResolutionInput) {
    return await resolveRecord(this.#database, input)
  }
  readonly #database: LegislationDatabase
  readonly #observeDatabaseQuery: DatabaseQueryObserver
  readonly #rankedPassageSearch?: RankedPassageSearch
  readonly #retrievalClient?: RetrievalModelClient

  constructor(
    database: LegislationDatabase,
    retrievalClient?: RetrievalModelClient,
    rankedPassageSearch?: RankedPassageSearch,
    observeDatabaseQuery: DatabaseQueryObserver = observeDatabaseQueryWithoutTelemetry
  ) {
    this.#database = database
    this.#observeDatabaseQuery = observeDatabaseQuery
    this.#rankedPassageSearch = rankedPassageSearch
    this.#retrievalClient = retrievalClient
  }

  async #observeQuery<Result>(
    name: DatabaseQueryName,
    pool: DatabasePoolName,
    operation: () => Promise<Result>
  ): Promise<Result> {
    return await this.#observeDatabaseQuery({ name, pool, revision: 1 }, operation)
  }

  async searchChanges(input: ChangeSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const cursor = decodeChangeCursor(input.cursor)

    const rows = await findChangeEvents(this.#database, {
      before: cursor.observedAt,
      beforeId: cursor.id,
      changeType: input.classification ?? input.changeType,
      jurisdictionId: input.jurisdictionId,
      limit: limit + 1,
      organizationId: input.organizationId,
      personId: input.personId,
      recordId: input.billId ?? input.recordId,
      recordType: input.billId === undefined ? input.recordType : "bill",
      observedFrom: input.observedFrom,
      observedTo: input.observedTo
    })

    const truncated = rows.length > limit
    const items = rows.slice(0, limit)
    const last = items.at(-1)

    return {
      items,
      nextCursor: truncated && last !== undefined ? encodeChangeCursor(last) : undefined,
      truncated
    }
  }

  async listJurisdictions(input: JurisdictionSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select()
      .from(jurisdictions)
      .where(
        and(
          input.classification === undefined ? undefined : eq(jurisdictions.classification, input.classification),
          input.query === undefined ? undefined : sql`${jurisdictions.name} ilike ${`${input.query}%`}`
        )
      )
      .orderBy(asc(jurisdictions.name), asc(jurisdictions.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(rows.length, "jurisdictions")
    }
  }

  async getJurisdiction(id: string) {
    const rows = await this.#database.select().from(jurisdictions).where(eq(jurisdictions.id, id)).limit(1)

    if (rows[0] === undefined) {
      throw new LegislationError("not_found", `Jurisdiction ${id} was not found`)
    }

    return rows[0]
  }

  async listSessions(input: SessionSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select()
      .from(legislativeSessions)
      .where(
        and(
          input.jurisdictionId === undefined ? undefined : eq(legislativeSessions.jurisdictionId, input.jurisdictionId),
          input.isActive === undefined ? undefined : eq(legislativeSessions.isActive, input.isActive),
          input.from === undefined ? undefined : gte(legislativeSessions.endDate, input.from),
          input.to === undefined ? undefined : lte(legislativeSessions.startDate, input.to)
        )
      )
      .orderBy(asc(legislativeSessions.startDate), asc(legislativeSessions.name), asc(legislativeSessions.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(rows.length, "sessions")
    }
  }

  async getSession(id: string) {
    const rows = await this.#database.select().from(legislativeSessions).where(eq(legislativeSessions.id, id)).limit(1)

    if (rows[0] === undefined) {
      throw new LegislationError("not_found", `Session ${id} was not found`)
    }

    return rows[0]
  }

  async browseBills(input: BillBrowseInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeBillBrowseCursor(input.cursor, input)
    const rows = await buildBillBrowseQuery(this.#database, input, limit, offset)
    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit).map(({ bill, latestActionAt }) => ({ ...bill, latestActionAt })),
      nextCursor: truncated ? encodeBillBrowseCursor(offset + limit, input) : undefined,
      truncated,
      warnings: coverageWarnings(rows.length, "bills")
    }
  }

  async getDocument(lookup: EntityLookup) {
    const document = await this.#database
      .select({ ...getTableColumns(billDocuments), bill: documentBillColumns })
      .from(billDocuments)
      .innerJoin(bills, eq(bills.id, billDocuments.billId))
      .where(eq(billDocuments.id, lookup.id))
      .limit(1)

    if (document[0] === undefined) {
      throw new LegislationError("not_found", `Document ${lookup.id} was not found`)
    }

    const sections = await this.getDocumentSections({
      cursor: lookup.cursor,
      documentId: lookup.id,
      limit: lookup.limit
    })

    return { document: document[0], sections }
  }

  async getDocumentSections(input: DocumentSectionLookup) {
    const limit = Math.min(Math.max(input.limit ?? SECTION_LIMIT, 1), SECTION_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select({
        ...getTableColumns(documentSections),
        billId: billDocuments.billId,
        title: billDocuments.title,
        classification: billDocuments.classification,
        versionCode: billDocuments.versionCode,
        documentDate: billDocuments.documentDate,
        sourceUrl: billDocuments.sourceUrl,
        bill: documentBillColumns
      })
      .from(documentSections)
      .innerJoin(billDocuments, eq(billDocuments.id, documentSections.documentId))
      .innerJoin(bills, eq(bills.id, billDocuments.billId))
      .where(eq(documentSections.documentId, input.documentId))
      .orderBy(asc(documentSections.ordinal))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(rows.length, "document sections")
    }
  }

  async getDocumentSection(input: Readonly<{ documentId: string; sectionId: string }>) {
    const rows = await this.#database
      .select({ document: billDocuments, section: documentSections, bill: documentBillColumns })
      .from(documentSections)
      .innerJoin(billDocuments, eq(documentSections.documentId, billDocuments.id))
      .innerJoin(bills, eq(bills.id, billDocuments.billId))
      .where(and(eq(documentSections.documentId, input.documentId), eq(documentSections.id, input.sectionId)))
      .limit(1)

    if (rows[0] === undefined) {
      throw new LegislationError("not_found", `Document section ${input.sectionId} was not found`)
    }

    return { document: { ...rows[0].document, bill: rows[0].bill }, section: rows[0].section }
  }

  async getPerson(lookup: EntityLookup) {
    const person = await this.#database
      .select({
        ...getTableColumns(people),
        jurisdictionName: jurisdictions.name,
        recordedCommitteeRoleCount: sql<number>`(select count(distinct (${organizationMemberships.organizationId}, ${organizationMemberships.role}))::integer from ${organizationMemberships} join ${organizations} on ${organizations.id} = ${organizationMemberships.organizationId} where ${organizationMemberships.personId} = ${people.id} and ${organizationMemberships.isActive} = true and ${organizations.classification} in ('committee', 'subcommittee'))`
      })
      .from(people)
      .leftJoin(jurisdictions, eq(jurisdictions.id, people.jurisdictionId))
      .where(eq(people.id, lookup.id))
      .limit(1)

    if (person[0] === undefined) {
      throw new LegislationError("not_found", `Person ${lookup.id} was not found`)
    }

    const [terms, memberships, sponsoredBills] = await Promise.all([
      this.#database
        .select()
        .from(legislativeTerms)
        .where(eq(legislativeTerms.personId, lookup.id))
        .orderBy(asc(legislativeTerms.startDate), asc(legislativeTerms.id))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.getMemberships({ limit: lookup.limit, personId: lookup.id }),
      this.getSponsoredBills({ ...lookup, id: lookup.id })
    ])

    return {
      memberships,
      person: person[0],
      sponsoredBills,
      terms: terms.slice(0, DETAIL_PREVIEW_LIMIT),
      termsTruncated: terms.length > DETAIL_PREVIEW_LIMIT,
      truncated: terms.length > DETAIL_PREVIEW_LIMIT || memberships.truncated || sponsoredBills.truncated,
      continuations: {
        terms: { collection: "person-terms", recordId: lookup.id },
        memberships: { personId: lookup.id },
        sponsoredBills: { id: lookup.id }
      }
    }
  }

  async searchPeople(input: PersonSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)
    const nameWords = input.query?.match(/[\p{L}\p{N}]+/gu) ?? []

    const nameMatch =
      nameWords.length > 0 ? and(...nameWords.map((word) => sql`${people.name} ilike ${`%${word}%`}`)) : sql`false`

    const rows = await this.#database
      .selectDistinct({ person: people })
      .from(people)
      .leftJoin(organizationMemberships, eq(organizationMemberships.personId, people.id))
      .where(
        and(
          input.jurisdictionId === undefined ? undefined : eq(people.jurisdictionId, input.jurisdictionId),
          input.organizationId === undefined
            ? undefined
            : eq(organizationMemberships.organizationId, input.organizationId),
          input.isActive === undefined ? undefined : eq(people.isActive, input.isActive),
          input.query === undefined
            ? undefined
            : sql`(${people.name} ilike ${`%${input.query}%`} or ${people.givenName} ilike ${`%${input.query}%`} or ${people.familyName} ilike ${`%${input.query}%`} or ${people.party} ilike ${`%${input.query}%`} or ${nameMatch} or exists (select 1 from ${personAliases} where ${personAliases.personId} = ${people.id} and ${personAliases.provenanceComplete} = true and ${publishedNameMatches(personAliases.name, input.query)}))`
        )
      )
      .orderBy(asc(people.name), asc(people.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit
    const items = rows.slice(0, limit).map((row) => row.person)

    return {
      items,
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(items.length, "people")
    }
  }

  async searchMentionRecords(query: string) {
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`
    const personScore = sql<number>`word_similarity(${query}, ${people.name})`
    const committeeScore = sql<number>`word_similarity(${query}, ${organizations.name})`

    const [personMatches, committeeMatches] = await Promise.all([
      this.#database
        .select({ ...getTableColumns(people), jurisdictionName: jurisdictions.name })
        .from(people)
        .leftJoin(jurisdictions, eq(people.jurisdictionId, jurisdictions.id))
        .where(sql`(${people.name} ilike ${pattern} or ${personScore} > 0.35)`)
        .orderBy(desc(personScore), asc(people.name), asc(people.id))
        .limit(5),
      this.#database
        .select({ ...getTableColumns(organizations), jurisdictionName: jurisdictions.name })
        .from(organizations)
        .leftJoin(jurisdictions, eq(organizations.jurisdictionId, jurisdictions.id))
        .where(
          and(
            eq(organizations.classification, "committee"),
            canonicalCommitteeSource(),
            sql`(${organizations.name} ilike ${pattern} or ${committeeScore} > 0.35)`
          )
        )
        .orderBy(desc(committeeScore), asc(organizations.name), asc(organizations.id))
        .limit(5)
    ])

    return { people: { items: personMatches }, committees: { items: committeeMatches } }
  }

  async getOrganization(lookup: EntityLookup) {
    const organization = await this.#database
      .select({
        ...getTableColumns(organizations),
        jurisdictionName: jurisdictions.name,
        recordedMemberCount: sql<number>`(select count(distinct ${organizationMemberships.personId})::integer from ${organizationMemberships} where ${organizationMemberships.organizationId} = ${organizations.id} and ${organizationMemberships.isActive} = true)`,
        chairName: sql<
          string | null
        >`(select string_agg(distinct ${people.name}, ', ' order by ${people.name}) from ${organizationMemberships} join ${people} on ${people.id} = ${organizationMemberships.personId} where ${organizationMemberships.organizationId} = ${organizations.id} and ${organizationMemberships.isActive} = true and ${organizationMemberships.role} in ('chair', 'co-chair'))`
      })
      .from(organizations)
      .leftJoin(jurisdictions, eq(jurisdictions.id, organizations.jurisdictionId))
      .where(and(eq(organizations.id, lookup.id), canonicalCommitteeSource()))
      .limit(1)

    if (organization[0] === undefined) {
      throw new LegislationError("not_found", `Organization ${lookup.id} was not found`)
    }

    const [children, memberships, billActivity, meetings] = await Promise.all([
      this.#database
        .select()
        .from(organizations)
        .where(and(eq(organizations.parentOrganizationId, lookup.id), canonicalCommitteeSource()))
        .orderBy(asc(organizations.name))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.getMemberships({ limit: lookup.limit, organizationId: lookup.id }),
      this.getCommitteeBillActivity(lookup),
      this.searchEvents({ organizationId: lookup.id, from: new Date(), status: ["scheduled"], limit: 1 })
    ])

    return {
      billActivity,
      children: children.slice(0, DETAIL_PREVIEW_LIMIT),
      truncated: children.length > DETAIL_PREVIEW_LIMIT || memberships.truncated || billActivity.truncated,
      memberships,
      organization: organization[0],
      nextMeeting: meetings.items[0] ?? null
    }
  }

  async searchOrganizations(input: OrganizationSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select()
      .from(organizations)
      .where(
        and(
          canonicalCommitteeSource(),
          input.jurisdictionId === undefined ? undefined : eq(organizations.jurisdictionId, input.jurisdictionId),
          input.parentOrganizationId === undefined
            ? undefined
            : eq(organizations.parentOrganizationId, input.parentOrganizationId),
          input.classification === undefined ? undefined : eq(organizations.classification, input.classification),
          input.isActive === undefined ? undefined : eq(organizations.isActive, input.isActive),
          input.query === undefined
            ? undefined
            : sql`(${organizations.name} ilike ${`%${input.query}%`} or ${publishedNameMatches(organizations.name, input.query)})`
        )
      )
      .orderBy(asc(organizations.name), asc(organizations.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit
    const items = rows.slice(0, limit)

    return {
      items,
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(items.length, "organizations")
    }
  }

  async getMemberships(input: MembershipLookup) {
    if (input.from && input.to && input.from > input.to) {
      throw new LegislationError("invalid_request", "Membership date range is reversed")
    }

    if (input.organizationId === undefined && input.personId === undefined) {
      throw new LegislationError("invalid_request", "Select a person or organization for membership lookup")
    }

    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select({ membership: organizationMemberships, organization: organizations, person: people })
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .innerJoin(people, eq(organizationMemberships.personId, people.id))
      .where(
        and(
          input.organizationId === undefined
            ? undefined
            : eq(organizationMemberships.organizationId, input.organizationId),
          input.personId === undefined ? undefined : eq(organizationMemberships.personId, input.personId),
          input.isCurrent === undefined ? undefined : eq(organizationMemberships.isActive, input.isCurrent),
          input.from === undefined
            ? undefined
            : sql`coalesce(${organizationMemberships.effectiveEndDate}, ${organizationMemberships.detectedEndDate}, '9999-12-31'::date) >= ${input.from}::date`,
          input.to === undefined
            ? undefined
            : sql`coalesce(${organizationMemberships.effectiveStartDate}, ${organizationMemberships.detectedStartDate}, '0001-01-01'::date) <= ${input.to}::date`
        )
      )
      .orderBy(asc(organizations.name), asc(people.name), asc(organizationMemberships.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated
    }
  }

  async getSponsoredBills(lookup: EntityLookup) {
    const limit = Math.min(Math.max(lookup.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(lookup.cursor)

    const rows = await this.#database
      .select({ bill: bills, sponsorship: billSponsors })
      .from(billSponsors)
      .innerJoin(bills, eq(billSponsors.billId, bills.id))
      .where(eq(billSponsors.personId, lookup.id))
      .orderBy(asc(bills.introducedAt), asc(bills.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated
    }
  }

  async getCommitteeBillActivity(lookup: EntityLookup) {
    const limit = Math.min(Math.max(lookup.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(lookup.cursor)

    const linkedRows = await this.#database
      .select({ bill: bills })
      .from(billOrganizations)
      .innerJoin(bills, eq(billOrganizations.billId, bills.id))
      .where(eq(billOrganizations.organizationId, lookup.id))
      .orderBy(asc(bills.introducedAt), asc(bills.id))
      .limit(limit + 1)
      .offset(offset)

    const organization =
      linkedRows.length > 0
        ? undefined
        : await this.#database
            .select({ name: organizations.name, jurisdictionId: organizations.jurisdictionId })
            .from(organizations)
            .where(eq(organizations.id, lookup.id))
            .limit(1)

    const fallbackRows =
      organization?.[0] === undefined
        ? []
        : await this.#database
            .select({ bill: bills })
            .from(bills)
            .where(
              and(
                eq(bills.jurisdictionId, organization[0].jurisdictionId),
                arrayContains(bills.committees, [organization[0].name])
              )
            )
            .orderBy(asc(bills.introducedAt), asc(bills.id))
            .limit(limit + 1)
            .offset(offset)

    const rows = linkedRows.length > 0 ? linkedRows : fallbackRows
    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit).map((row) => row.bill),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: linkedRows.length > 0 ? [] : ["Unlinked records use bounded committee-name matching"]
    }
  }

  async searchEvents(input: EventSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select({ event: legislativeEvents })
      .from(legislativeEvents)
      .where(
        and(
          input.query === undefined ? undefined : sql`${legislativeEvents.name} ilike ${`%${input.query}%`}`,
          input.jurisdictionId === undefined ? undefined : eq(legislativeEvents.jurisdictionId, input.jurisdictionId),
          input.organizationId === undefined
            ? undefined
            : sql`exists (select 1 from ${eventParticipants} where ${eventParticipants.eventId} = ${legislativeEvents.id} and ${eventParticipants.organizationId} = ${input.organizationId})`,
          input.classification === undefined
            ? undefined
            : inArray(legislativeEvents.classification, input.classification),
          input.status === undefined ? undefined : inArray(legislativeEvents.status, input.status),
          input.from === undefined ? undefined : gte(legislativeEvents.startAt, input.from),
          input.to === undefined ? undefined : lte(legislativeEvents.startAt, input.to),
          eq(legislativeEvents.isDeleted, false)
        )
      )
      .orderBy(...eventSearchOrder(input.sort))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit
    const items = rows.slice(0, limit).map((row) => row.event)

    return {
      items,
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(items.length, "events")
    }
  }

  async getEvent(lookup: EntityLookup) {
    const event = await this.#database
      .select()
      .from(legislativeEvents)
      .where(eq(legislativeEvents.id, lookup.id))
      .limit(1)

    if (event[0] === undefined) {
      throw new LegislationError("not_found", `Event ${lookup.id} was not found`)
    }

    const [agendaItems, documents, participants, relatedBills, outcomes] = await Promise.all([
      this.#database
        .select()
        .from(eventAgendaItems)
        .where(eq(eventAgendaItems.eventId, lookup.id))
        .orderBy(asc(eventAgendaItems.ordinal))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.#database
        .select()
        .from(eventDocuments)
        .where(eq(eventDocuments.eventId, lookup.id))
        .orderBy(asc(eventDocuments.id))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.#database
        .select({ participant: eventParticipants, organization: organizations, person: people })
        .from(eventParticipants)
        .leftJoin(organizations, eq(eventParticipants.organizationId, organizations.id))
        .leftJoin(people, eq(eventParticipants.personId, people.id))
        .where(eq(eventParticipants.eventId, lookup.id))
        .orderBy(asc(eventParticipants.id))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.#database
        .select({ bill: bills, classification: eventBills.classification })
        .from(eventBills)
        .innerJoin(bills, eq(eventBills.billId, bills.id))
        .where(eq(eventBills.eventId, lookup.id))
        .orderBy(asc(bills.id))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.#database
        .select()
        .from(eventOutcomeLinks)
        .where(eq(eventOutcomeLinks.eventId, lookup.id))
        .orderBy(asc(eventOutcomeLinks.createdAt), asc(eventOutcomeLinks.id))
        .limit(DETAIL_PREVIEW_LIMIT + 1)
    ])

    const truncated = [agendaItems, documents, outcomes, participants, relatedBills].some(
      (items) => items.length > DETAIL_PREVIEW_LIMIT
    )

    return {
      agendaItems: agendaItems.slice(0, DETAIL_PREVIEW_LIMIT),
      documents: documents.slice(0, DETAIL_PREVIEW_LIMIT),
      event: event[0],
      outcomes: outcomes.slice(0, DETAIL_PREVIEW_LIMIT),
      participants: participants.slice(0, DETAIL_PREVIEW_LIMIT),
      relatedBills: relatedBills.slice(0, DETAIL_PREVIEW_LIMIT),
      truncated,
      continuations: truncated
        ? ["meeting-agenda", "meeting-documents", "meeting-participants", "meeting-bills", "meeting-outcomes"].map(
            (collection) => ({ collection, recordId: lookup.id })
          )
        : []
    }
  }

  async getBillSchedule(input: EventSearchInput & { billId: string }) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select({ event: legislativeEvents })
      .from(eventBills)
      .innerJoin(legislativeEvents, eq(eventBills.eventId, legislativeEvents.id))
      .where(
        and(
          eq(eventBills.billId, input.billId),
          input.from === undefined ? undefined : gte(legislativeEvents.startAt, input.from),
          input.to === undefined ? undefined : lte(legislativeEvents.startAt, input.to)
        )
      )
      .orderBy(asc(legislativeEvents.startAt), asc(legislativeEvents.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit

    return {
      items: rows.slice(0, limit).map((row) => row.event),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated
    }
  }

  async getCalendar(input: EventSearchInput) {
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)

    const rows = await this.#database
      .select()
      .from(calendarEntries)
      .where(
        and(
          input.jurisdictionId === undefined ? undefined : eq(calendarEntries.jurisdictionId, input.jurisdictionId),
          input.organizationId === undefined ? undefined : eq(calendarEntries.organizationId, input.organizationId),
          input.from === undefined ? undefined : gte(calendarEntries.startAt, input.from),
          input.to === undefined ? undefined : lte(calendarEntries.startAt, input.to)
        )
      )
      .orderBy(asc(calendarEntries.startAt), asc(calendarEntries.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit
    const items = rows.slice(0, limit)

    return {
      items,
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(items.length, "calendar entries")
    }
  }

  async searchVotes(input: VoteSearchInput) {
    validateVoteDateRange(input.from, input.to)
    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)
    const sortTimestamp = voteSortTimestamp()

    const rows = await this.#database
      .selectDistinct({ vote: votes, sortTimestamp })
      .from(votes)
      .leftJoin(votePositions, eq(votePositions.voteId, votes.id))
      .where(
        and(
          input.query === undefined ? undefined : sql`${votes.motion} ilike ${`%${input.query}%`}`,
          input.billId === undefined ? undefined : eq(votes.billId, input.billId),
          input.organizationId === undefined ? undefined : eq(votes.organizationId, input.organizationId),
          input.personId === undefined ? undefined : eq(votePositions.personId, input.personId),
          input.from === undefined ? undefined : voteDateBound(input.from, "from"),
          input.to === undefined ? undefined : voteDateBound(input.to, "to")
        )
      )
      .orderBy(asc(sortTimestamp), asc(votes.id))
      .limit(limit + 1)
      .offset(offset)

    const truncated = rows.length > limit
    const items = rows.slice(0, limit).map((row) => row.vote)

    return {
      items,
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: coverageWarnings(items.length, "votes")
    }
  }

  async getVote(lookup: EntityLookup) {
    const vote = await this.#database
      .select({
        ...getTableColumns(votes),
        organizationName: organizations.name
      })
      .from(votes)
      .leftJoin(organizations, eq(organizations.id, votes.organizationId))
      .where(eq(votes.id, lookup.id))
      .limit(1)

    if (vote[0] === undefined) {
      throw new LegislationError("not_found", `Vote ${lookup.id} was not found`)
    }

    const positions = await this.#database
      .select({ person: { id: people.id, name: people.name }, position: votePositions })
      .from(votePositions)
      .leftJoin(people, eq(votePositions.personId, people.id))
      .where(eq(votePositions.voteId, lookup.id))
      .orderBy(asc(votePositions.option), asc(votePositions.sourceIdentity))
      .limit(DETAIL_PREVIEW_LIMIT + 1)

    return {
      positions: positions.slice(0, DETAIL_PREVIEW_LIMIT),
      vote: vote[0],
      positionsTruncated: positions.length > DETAIL_PREVIEW_LIMIT,
      continuation:
        positions.length > DETAIL_PREVIEW_LIMIT ? { collection: "vote-positions", recordId: lookup.id } : undefined
    }
  }

  async getBillVotes(input: Readonly<{ billId: string; cursor?: string; limit?: number }>) {
    const offset = decodeOffset(input.cursor)

    const page = await this.searchVotes({
      billId: input.billId,
      cursor: input.cursor,
      limit: Math.min(input.limit ?? 25, 25)
    })

    const items = []
    let responseBytes = 0

    for (const vote of page.items) {
      const detail = await this.getVote({ id: vote.id })
      const itemBytes = Buffer.byteLength(JSON.stringify(detail), "utf8")

      if (items.length > 0 && responseBytes + itemBytes > DETAIL_RESPONSE_TARGET_BYTES) {
        break
      }

      items.push(detail)
      responseBytes += itemBytes
    }

    const truncated = page.truncated || items.length < page.items.length

    return {
      ...page,
      items,
      nextCursor: truncated ? encodeOffset(offset + items.length) : undefined,
      truncated
    }
  }

  async searchAmendments(input: AmendmentSearchInput): Promise<AmendmentSearchResult> {
    const mode = input.mode ?? "lexical"

    if (input.query !== undefined && mode !== "lexical") {
      const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
      const offset = decodeOffset(input.cursor)
      const candidateLimit = embeddingQueryRouteFor("search_amendments").candidateLimit
      const queryEmbedding = await this.#embedQueryWithModel("search_amendments", input.query)

      const [structuredRows, documentRows] = await Promise.all([
        semanticStructuredAmendmentSearch(this.#database, {
          billId: input.billId,
          embedding: queryEmbedding.embedding,
          jurisdictionId: input.jurisdictionId,
          limit: candidateLimit,
          sponsorPersonId: input.sponsorPersonId
        }),
        input.sponsorPersonId === undefined
          ? semanticDocumentAmendmentSearch(this.#database, {
              billId: input.billId,
              embedding: queryEmbedding.embedding,
              jurisdictionId: input.jurisdictionId,
              limit: candidateLimit
            })
          : Promise.resolve([])
      ])

      const structured = structuredRows.map(({ amendment, distance }) => ({
        ...amendment,
        distance,
        id: amendment.id,
        recordType: "structured" as const
      }))

      const documents = [
        ...new Map(
          documentRows.map(({ distance, document, jurisdictionId }) => {
            const amendment = projectDocumentBackedAmendment(document, jurisdictionId)

            return [amendment.id, { ...amendment, distance }] as const
          })
        ).values()
      ]

      const semantic = reciprocalRankFusionWithScores<AmendmentSearchItem>(structured, documents, candidateLimit)

      const ranked =
        mode === "semantic"
          ? semantic
          : reciprocalRankFusionWithScores(
              (
                await this.searchAmendments({
                  ...input,
                  cursor: undefined,
                  limit: candidateLimit,
                  mode: "lexical"
                })
              ).items.map((item) => ({ ...item, id: item.id })),
              semantic,
              candidateLimit
            )

      const page = paginateSearchRows(ranked, limit, offset, ranked.length === candidateLimit)
      const includesDocumentBackedAmendment = page.items.some((item) => item.recordType === "document")

      return {
        ...page,
        search: { isReranked: false, models: [{ model: queryEmbedding.model, purpose: "embedding" }] },
        warnings: [
          ...coverageWarnings(page.items.length, "amendments"),
          ...(includesDocumentBackedAmendment
            ? [
                "Some state amendments are document-backed records. They include the published file metadata but do not claim normalized sponsors, actions, or votes."
              ]
            : [])
        ]
      }
    }

    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(input.cursor)
    const candidateLimit = offset + limit + 1

    const [structuredRows, documentRows] = await Promise.all([
      this.#database
        .select()
        .from(amendments)
        .where(
          and(
            input.billId === undefined ? undefined : eq(amendments.billId, input.billId),
            input.jurisdictionId === undefined ? undefined : eq(amendments.jurisdictionId, input.jurisdictionId),
            input.sponsorPersonId === undefined ? undefined : eq(amendments.sponsorPersonId, input.sponsorPersonId),
            input.query === undefined
              ? undefined
              : sql`(${amendments.printedIdentifier} ilike ${`%${input.query}%`} or ${amendments.purpose} ilike ${`%${input.query}%`} or ${amendments.description} ilike ${`%${input.query}%`})`
          )
        )
        .orderBy(asc(amendments.submittedDate), asc(amendments.id))
        .limit(candidateLimit),
      input.sponsorPersonId === undefined
        ? this.#database
            .select({ document: billDocuments, jurisdictionId: bills.jurisdictionId })
            .from(billDocuments)
            .innerJoin(bills, eq(billDocuments.billId, bills.id))
            .where(
              and(
                eq(billDocuments.classification, "amendment"),
                input.billId === undefined ? undefined : eq(billDocuments.billId, input.billId),
                input.jurisdictionId === undefined ? undefined : eq(bills.jurisdictionId, input.jurisdictionId),
                input.query === undefined ? undefined : sql`${billDocuments.title} ilike ${`%${input.query}%`}`
              )
            )
            .orderBy(asc(billDocuments.documentDate), asc(billDocuments.id))
            .limit(candidateLimit)
        : Promise.resolve([])
    ])

    const merged = [
      ...structuredRows.map((amendment) => ({ ...amendment, recordType: "structured" as const })),
      ...documentRows.map(({ document, jurisdictionId }) => projectDocumentBackedAmendment(document, jurisdictionId))
    ].sort((left, right) => amendmentSortKey(left).localeCompare(amendmentSortKey(right)))

    const items = merged.slice(offset, offset + limit)
    const truncated = merged.length > offset + limit
    const includesDocumentBackedAmendment = items.some((item) => item.recordType === "document")

    return {
      items,
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: [
        ...coverageWarnings(items.length, "amendments"),
        ...(includesDocumentBackedAmendment
          ? [
              "Some state amendments are document-backed records. They include the published file metadata but do not claim normalized sponsors, actions, or votes."
            ]
          : [])
      ]
    }
  }

  /**
   * Public amendment search uses a cursor bound to its full filter set. The
   * older internal amendment lookup remains for MCP compatibility; this path
   * searches the canonical persisted structured and document-backed records
   * directly before they are projected by the HTTP boundary.
   */
  async searchAmendmentHits(input: ApiAmendmentSearchInput): Promise<AmendmentSearchPage<AmendmentSearchCandidate>> {
    const offset = decodeAmendmentSearchCursor(input.cursor, input)
    const candidateLimit = input.mode === "lexical" ? offset + input.limit + 1 : 25

    const queryEmbedding =
      input.mode === "lexical" ? undefined : await this.#embedQueryWithModel("search_amendments", input.query)

    const semantic =
      queryEmbedding === undefined
        ? []
        : await semanticAmendmentCandidates(this.#database, input, queryEmbedding.embedding, candidateLimit)

    const semanticCandidates = semantic.flat()

    const lexical =
      input.mode === "semantic"
        ? []
        : await lexicalAmendmentCandidates(
            this.#database,
            input,
            candidateLimit,
            input.mode === "hybrid"
              ? {
                  document: semanticCandidates
                    .filter((candidate) => candidate.recordType === "document")
                    .map((candidate) => candidate.document.id),
                  structured: semanticCandidates
                    .filter((candidate) => candidate.recordType === "structured")
                    .map((candidate) => candidate.amendment.id)
                }
              : undefined
          )

    const candidates = fuseAmendmentSearchCandidates(
      [...lexical, ...semantic],
      input.mode === "lexical" ? candidateLimit : 25
    )

    const items = candidates.slice(offset, offset + input.limit)
    const candidateCapReached = input.mode !== "lexical" && [...lexical, ...semantic].some((list) => list.length >= 25)
    const pageState = amendmentSearchPageState(candidates.length, offset, input.limit, candidateCapReached)

    return {
      items,
      nextCursor:
        pageState.nextOffset === undefined ? undefined : encodeAmendmentSearchCursor(pageState.nextOffset, input),
      search: {
        isReranked: false,
        models: queryEmbedding === undefined ? [] : [{ model: queryEmbedding.model, purpose: "embedding" }]
      },
      truncated: pageState.truncated,
      warnings: coverageWarnings(items.length, "amendments")
    }
  }

  async getAmendment(lookup: EntityLookup) {
    const documentId = documentIdFromAmendmentId(lookup.id)

    if (documentId !== undefined) {
      const rows = await this.#database
        .select({ document: billDocuments, jurisdictionId: bills.jurisdictionId })
        .from(billDocuments)
        .innerJoin(bills, eq(billDocuments.billId, bills.id))
        .where(and(eq(billDocuments.id, documentId), eq(billDocuments.classification, "amendment")))
        .limit(1)

      const row = rows[0]

      if (row === undefined) {
        throw new LegislationError("not_found", `Amendment ${lookup.id} was not found`)
      }

      return {
        actions: [],
        amendment: projectDocumentBackedAmendment(row.document, row.jurisdictionId),
        document: row.document,
        materials: [],
        votes: []
      }
    }

    const amendment = await this.#database
      .select({
        ...getTableColumns(amendments),
        jurisdictionName: jurisdictions.name,
        billIdentifier: bills.identifier,
        billTitle: bills.title
      })
      .from(amendments)
      .leftJoin(jurisdictions, eq(jurisdictions.id, amendments.jurisdictionId))
      .leftJoin(bills, eq(bills.id, amendments.billId))
      .where(eq(amendments.id, lookup.id))
      .limit(1)

    if (amendment[0] === undefined) {
      throw new LegislationError("not_found", `Amendment ${lookup.id} was not found`)
    }

    const [actions, materials, amendmentVotes] = await Promise.all([
      this.#database
        .select()
        .from(amendmentActions)
        .where(eq(amendmentActions.amendmentId, lookup.id))
        .orderBy(asc(amendmentActions.ordinal))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.#database
        .select({ link: supportingMaterialLinks, material: supportingMaterialSummaryColumns })
        .from(supportingMaterialLinks)
        .innerJoin(supportingMaterials, eq(supportingMaterialLinks.materialId, supportingMaterials.id))
        .where(eq(supportingMaterialLinks.amendmentId, lookup.id))
        .orderBy(asc(supportingMaterials.documentDate), asc(supportingMaterials.id))
        .limit(DETAIL_PREVIEW_LIMIT + 1),
      this.#database
        .select()
        .from(votes)
        .where(eq(votes.amendmentId, lookup.id))
        .orderBy(asc(votes.heldAt))
        .limit(DETAIL_PREVIEW_LIMIT + 1)
    ])

    return {
      actions: actions.slice(0, DETAIL_PREVIEW_LIMIT),
      amendment: { ...amendment[0], recordType: "structured" as const },
      materials: materials.slice(0, DETAIL_PREVIEW_LIMIT),
      votes: amendmentVotes.slice(0, DETAIL_PREVIEW_LIMIT),
      truncated: [actions, materials, amendmentVotes].some((items) => items.length > DETAIL_PREVIEW_LIMIT)
    }
  }

  async searchSupportingMaterials(input: SupportingMaterialSearchInput): Promise<SupportingMaterialSearchResult> {
    const mode = input.mode ?? "lexical"

    if (input.query !== undefined && mode === "lexical") {
      return await this.#observeQuery("supporting_material.search.lexical", "canonical", async () =>
        this.#searchLexicalSupportingMaterials(input)
      )
    }

    if (input.query !== undefined && mode !== "lexical") {
      const query = input.query
      const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
      const offset = decodeSupportingMaterialSearchCursor(input.cursor, input)
      const candidateLimit = embeddingQueryRouteFor("search_supporting_materials").candidateLimit

      const semanticSearch = async () => {
        const queryEmbedding = await this.#embedQueryWithModel("search_supporting_materials", query)

        const rows = await this.#observeQuery("supporting_material.search.semantic", "canonical", async () =>
          semanticSupportingMaterialSearch(this.#database, {
            amendmentIds: supportingMaterialFilterValues(input.amendmentIds, input.amendmentId),
            billIds: supportingMaterialFilterValues(input.billIds, input.billId),
            classifications: supportingMaterialFilterValues(input.classifications, input.classification),
            documentFrom: input.documentFrom,
            documentTo: input.documentTo,
            embedding: queryEmbedding.embedding,
            eventIds: supportingMaterialFilterValues(input.eventIds, input.eventId),
            jurisdictionIds: supportingMaterialFilterValues(input.jurisdictionIds, input.jurisdictionId),
            limit: candidateLimit,
            organizationIds: supportingMaterialFilterValues(input.organizationIds, input.organizationId),
            processingStatus: input.processingStatus,
            sessionIds: input.sessionIds,
            updatedFrom: input.updatedFrom,
            updatedTo: input.updatedTo,
            updatedToExclusive: input.updatedToExclusive
          })
        )

        return { model: queryEmbedding.model, rows }
      }

      const lexicalSearch = async () =>
        (
          await this.searchSupportingMaterials({
            ...input,
            cursor: undefined,
            limit: candidateLimit,
            mode: "lexical"
          })
        ).items.map(
          ({
            amendmentIds: _amendmentIds,
            billIds: _billIds,
            meetingIds: _meetingIds,
            organizationIds: _organizationIds,
            ...item
          }) => ({ ...item, id: item.id })
        )

      const [semanticResult, lexicalResult] =
        mode === "hybrid"
          ? await Promise.allSettled([semanticSearch(), lexicalSearch()])
          : [await semanticSearch().then((value) => ({ status: "fulfilled" as const, value })), undefined]

      const branches =
        lexicalResult === undefined
          ? { semantic: semanticResult.status === "fulfilled" ? semanticResult.value : undefined, warnings: [] }
          : resolveSupportingMaterialHybridBranches(semanticResult, lexicalResult)

      const semanticRows = branches.semantic?.rows ?? []

      const semantic: SupportingMaterialRanked[] = [
        ...new Map(
          semanticRows.map(
            ({ distance, material, sectionId }) =>
              [material.id, { ...material, distance, id: material.id, semanticSectionId: sectionId }] as const
          )
        ).values()
      ]

      const ranked: SupportingMaterialRanked[] =
        mode === "semantic"
          ? semantic
          : reciprocalRankFusionWithScores(branches.lexical ?? [], semantic, candidateLimit)

      const semanticById = new Map(semantic.map((item) => [item.id, item]))

      const page = paginateCappedSearchRows(
        ranked.map((item) => {
          const semanticItem = semanticById.get(item.id)

          return semanticItem === undefined
            ? item
            : {
                ...item,
                distance: semanticItem.distance,
                semanticSectionId: semanticItem.semanticSectionId
              }
        }),
        limit,
        offset,
        ranked.length === candidateLimit
      )

      const items = await this.#withSupportingMaterialLinkIds(page.items)

      return {
        ...page,
        items,
        nextCursor:
          page.nextCursor === undefined
            ? undefined
            : encodeSupportingMaterialSearchCursor(offset + items.length, input),
        search:
          branches.semantic === undefined
            ? undefined
            : {
                isReranked: false,
                models: [{ model: branches.semantic.model, purpose: "embedding" as const }]
              },
        warnings: [...branches.warnings, ...coverageWarnings(items.length, "supporting materials")]
      }
    }

    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeSupportingMaterialCollectionCursor(input.cursor, input)
    const rows = await buildSupportingMaterialCollectionQuery(this.#database, input, limit, offset)
    const truncated = rows.length > limit
    const items = await this.#withSupportingMaterialLinkIds(rows.slice(0, limit).map((row) => row.material))

    return {
      items,
      nextCursor: truncated ? encodeSupportingMaterialCollectionCursor(offset + limit, input) : undefined,
      truncated,
      warnings: coverageWarnings(items.length, "supporting materials")
    }
  }

  async #searchLexicalSupportingMaterials(
    input: SupportingMaterialSearchInput
  ): Promise<SupportingMaterialSearchResult> {
    const query = input.query

    if (query === undefined) {
      throw new LegislationError("invalid_request", "Supporting material lexical search requires query")
    }

    const limit = Math.min(Math.max(input.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeSupportingMaterialSearchCursor(input.cursor, input)
    let rows: LexicalSupportingMaterialCandidate[]

    try {
      rows = await this.#database.transaction(async (transaction) => {
        await transaction.execute(
          sql`select set_config('statement_timeout', ${String(LEXICAL_SUPPORTING_MATERIAL_SEARCH_TIMEOUT_MS)}, true)`
        )

        const candidateRows = await transaction.execute<LexicalSupportingMaterialCandidate>(
          buildLexicalSupportingMaterialCandidateQuery(input, query, limit, offset)
        )

        return candidateRows.rows
      })
    } catch (error) {
      if (isPostgresStatementTimeout(error)) {
        throw new LegislationError("dependency_unavailable", "The supporting material search timed out.", {
          cause: error,
          details: { reason: "timeout", retryable: true }
        })
      }

      throw error
    }

    const pageCandidates = rows.slice(0, limit)
    const candidateIds = pageCandidates.map((row) => row.id)
    const candidateSectionIds = pageCandidates.map((row) => row.sectionId)

    const summariesAndSections =
      candidateIds.length === 0
        ? []
        : await this.#database
            .select({ material: supportingMaterialSummaryColumns, section: supportingMaterialSections })
            .from(supportingMaterials)
            .leftJoin(
              supportingMaterialSections,
              and(
                eq(supportingMaterialSections.materialId, supportingMaterials.id),
                inArray(supportingMaterialSections.id, candidateSectionIds)
              )
            )
            .where(inArray(supportingMaterials.id, candidateIds))

    const summariesAndSectionsByMaterialId = new Map(
      summariesAndSections.map(({ material, section }) => [material.id, { material, section }])
    )

    const rankedMaterials = pageCandidates.flatMap((row) => {
      const value = summariesAndSectionsByMaterialId.get(row.id)

      if (value === undefined) {
        return []
      }

      const matchedFields = [
        ...(row.titleScore === null ? [] : (["title"] as const)),
        ...(row.sectionScore === null ? [] : (["sectionText"] as const))
      ]

      return [
        {
          ...value.material,
          id: value.material.id,
          ...(value.section && {
            lexicalEvidence: {
              lexicalScore: row.lexicalScore,
              matchedFields,
              section: value.section,
              snippet: row.matchedSectionId === value.section.id ? row.snippet : null
            }
          }),
          score: row.lexicalScore
        }
      ]
    })

    const pageState = lexicalSupportingMaterialPageState(
      offset,
      limit,
      rows.length,
      rows[0]?.candidateWindowCapped === true
    )

    const items = await this.#withSupportingMaterialLinkIds(rankedMaterials)

    return {
      items,
      nextCursor:
        pageState.nextCursor === undefined
          ? undefined
          : encodeSupportingMaterialSearchCursor(offset + items.length, input),
      truncated: pageState.truncated,
      warnings: coverageWarnings(items.length, "supporting materials")
    }
  }

  /**
   * The public search endpoint needs more than collection rows: each result
   * must identify the persisted section that supports the match and preserve
   * the ranking values actually returned by PostgreSQL/vector search. The MCP
   * collection method above remains summary-oriented.
   */
  async searchSupportingMaterialHits(input: SupportingMaterialSearchInput): Promise<SupportingMaterialSearchHitResult> {
    if (input.query === undefined) {
      throw new LegislationError("invalid_request", "Supporting material search requires query")
    }

    const mode = input.mode ?? "lexical"
    const page = await this.searchSupportingMaterials(input)

    const semanticSectionIds = [
      ...new Set(
        page.items.flatMap((material) => (material.semanticSectionId === undefined ? [] : [material.semanticSectionId]))
      )
    ]

    const semanticSections =
      semanticSectionIds.length === 0
        ? []
        : await this.#database
            .select()
            .from(supportingMaterialSections)
            .where(inArray(supportingMaterialSections.id, semanticSectionIds))

    const semanticSectionsById = new Map(semanticSections.map((section) => [section.id, section]))
    const items = page.items.map((material) => this.#supportingMaterialSearchHit(material, mode, semanticSectionsById))

    return {
      ...page,
      items,
      search: page.search ?? { isReranked: false, models: [] }
    }
  }

  #supportingMaterialSearchHit(
    material: SupportingMaterialRead,
    mode: "hybrid" | "lexical" | "semantic",
    semanticSectionsById: ReadonlyMap<string, typeof supportingMaterialSections.$inferSelect>
  ): SupportingMaterialSearchHitRead {
    if (mode === "lexical") {
      const lexical = material.lexicalEvidence

      if (lexical === undefined) {
        throw new LegislationError(
          "unprocessable",
          "Supporting material lexical search did not preserve match evidence"
        )
      }

      return {
        ...material,
        lexicalScore: lexical.lexicalScore,
        matchedFields: lexical.matchedFields,
        rerankScore: null,
        score: lexical.lexicalScore,
        section: lexical.section,
        semanticScore: null,
        snippet: lexical.snippet
      }
    }

    const semanticScore = material.distance === undefined ? null : 1 - material.distance

    if ((mode === "semantic" || mode === "hybrid") && semanticScore !== null && !Number.isFinite(semanticScore)) {
      throw new LegislationError("unprocessable", "Supporting material semantic score is not finite")
    }

    if (mode === "semantic" && semanticScore === null) {
      throw new LegislationError("unprocessable", "Supporting material semantic search did not preserve a vector score")
    }

    const lexicalEvidence = material.lexicalEvidence

    const lexical =
      lexicalEvidence === undefined
        ? { matchedFields: [] as const, score: null, section: undefined, sectionId: undefined, snippet: null }
        : {
            matchedFields: lexicalEvidence.matchedFields,
            score: lexicalEvidence.lexicalScore,
            section: lexicalEvidence.section,
            sectionId: lexicalEvidence.section.id,
            snippet: lexicalEvidence.snippet
          }

    const preferredSectionId = material.semanticSectionId ?? lexical.sectionId

    let section =
      lexical.section !== undefined && preferredSectionId === lexical.section.id ? lexical.section : undefined

    if (section === undefined && preferredSectionId !== undefined) {
      section = semanticSectionsById.get(preferredSectionId)
    }

    if (section === undefined || section.materialId !== material.id) {
      throw new LegislationError("unprocessable", "Supporting material search result has no persisted matching section")
    }

    const matchedFields = [
      ...new Set([...lexical.matchedFields, ...(semanticScore === null ? [] : (["semantic"] as const))])
    ]

    if (matchedFields.length === 0) {
      throw new LegislationError("unprocessable", "Supporting material search did not preserve a match explanation")
    }

    const score = supportingMaterialSearchScore(mode, lexical.score, semanticScore, material.score)

    if (score === null || score === undefined || !Number.isFinite(score)) {
      throw new LegislationError("unprocessable", "Supporting material search did not preserve a ranking score")
    }

    return {
      ...material,
      lexicalScore: lexical.score,
      matchedFields,
      rerankScore: null,
      score,
      section,
      semanticScore,
      snippet: section.id === lexical.sectionId ? lexical.snippet : null
    }
  }

  async getSupportingMaterial(lookup: EntityLookup) {
    const material = await this.#database
      .select(supportingMaterialSummaryColumns)
      .from(supportingMaterials)
      .where(eq(supportingMaterials.id, lookup.id))
      .limit(1)

    if (material[0] === undefined) {
      throw new LegislationError("not_found", `Supporting material ${lookup.id} was not found`)
    }

    const limit = Math.min(Math.max(lookup.limit ?? SECTION_LIMIT, 1), SECTION_LIMIT)
    const offset = decodeOffset(lookup.cursor)

    const [linkRows, sections, aggregate] = await Promise.all([
      readSupportingMaterialLinks(this.#database, lookup.id, MATERIAL_LINK_PREVIEW_LIMIT + 1),
      this.#database
        .select()
        .from(supportingMaterialSections)
        .where(eq(supportingMaterialSections.materialId, lookup.id))
        .orderBy(asc(supportingMaterialSections.ordinal))
        .limit(limit + 1)
        .offset(offset),
      this.#database
        .select({
          sectionCount: sql<number>`count(*)::integer`,
          textCharacterCount: sql<number>`coalesce(sum(length(${supportingMaterialSections.text})), 0)::integer`
        })
        .from(supportingMaterialSections)
        .where(eq(supportingMaterialSections.materialId, lookup.id))
    ])

    const sectionsTruncated = sections.length > limit
    const linksTruncated = linkRows.length > MATERIAL_LINK_PREVIEW_LIMIT
    const links = linkRows.slice(0, MATERIAL_LINK_PREVIEW_LIMIT)
    const materialRead = this.#supportingMaterialRead(material[0], links)

    return {
      links,
      linksTruncated,
      material: {
        ...materialRead,
        linksTruncated,
        byteSize: null,
        sectionCount: aggregate[0]?.sectionCount ?? 0,
        storedUrl: null,
        textCharacterCount: aggregate[0]?.textCharacterCount ?? 0
      },
      nextCursor: sectionsTruncated ? encodeOffset(offset + limit) : undefined,
      sections: sections.slice(0, limit),
      truncated: sectionsTruncated || linksTruncated
    }
  }

  async #withSupportingMaterialLinkIds(
    materials: readonly SupportingMaterialRanked[]
  ): Promise<SupportingMaterialRead[]> {
    if (materials.length === 0) {
      return []
    }

    const links = await this.#database
      .select()
      .from(supportingMaterialLinks)
      .where(
        inArray(
          supportingMaterialLinks.materialId,
          materials.map((material) => material.id)
        )
      )
      .orderBy(
        asc(supportingMaterialLinks.materialId),
        asc(supportingMaterialLinks.billId),
        asc(supportingMaterialLinks.amendmentId),
        asc(supportingMaterialLinks.eventId),
        asc(supportingMaterialLinks.organizationId)
      )

    const byMaterial = new Map<string, (typeof links)[number][]>()

    for (const link of links) {
      const current = byMaterial.get(link.materialId)

      if (current === undefined) {
        byMaterial.set(link.materialId, [link])
      } else {
        current.push(link)
      }
    }

    return materials.map((material) => this.#supportingMaterialRead(material, byMaterial.get(material.id) ?? []))
  }

  #supportingMaterialRead(
    material: SupportingMaterialRanked,
    links: readonly (typeof supportingMaterialLinks.$inferSelect)[]
  ): SupportingMaterialRead {
    return {
      ...material,
      amendmentIds: materialLinkIds(links, "amendmentId"),
      billIds: materialLinkIds(links, "billId"),
      meetingIds: materialLinkIds(links, "eventId"),
      organizationIds: materialLinkIds(links, "organizationId")
    }
  }

  async getSupportingMaterialSection(input: SupportingMaterialSectionLookup) {
    const rows = await this.#database
      .select({ material: supportingMaterials, section: supportingMaterialSections })
      .from(supportingMaterialSections)
      .innerJoin(supportingMaterials, eq(supportingMaterialSections.materialId, supportingMaterials.id))
      .where(
        and(
          eq(supportingMaterialSections.materialId, input.materialId),
          eq(supportingMaterialSections.id, input.sectionId)
        )
      )
      .limit(1)

    if (rows[0] === undefined) {
      throw new LegislationError("not_found", `Supporting material section ${input.sectionId} was not found`)
    }

    return rows[0]
  }

  async searchBills(input: SearchInput & { mode?: "hybrid" | "lexical" | "semantic" }): Promise<BillSearchResultPage> {
    const mode = input.mode ?? "hybrid"

    if (mode === "lexical") {
      const lexical = await this.#observeQuery("bill.search.lexical", "canonical", async () =>
        lexicalBillSearch(this.#database, input)
      )

      return { ...lexical, search: { isReranked: false, models: [] } }
    }

    const queryEmbedding = await this.#embedQueryWithModel("search_bills", input.query)
    const cursorInput = { ...input, mode }
    const { limit, offset } = validateSearchInput(cursorInput, true)
    const candidateLimit = embeddingQueryRouteFor("search_bills").candidateLimit
    const rerankModel = embeddingQueryRouteFor("search_bills").rerank?.model

    if (rerankModel === undefined) {
      throw new LegislationError("dependency_unavailable", "Bill search reranking is not configured")
    }

    if (mode === "semantic") {
      const semantic = await this.#observeQuery("bill.search.semantic", "canonical", async () =>
        semanticBillSearch(this.#database, {
          ...input,
          cursor: undefined,
          embedding: queryEmbedding.embedding,
          limit: candidateLimit
        })
      )

      const reranked = await this.#rerank(
        "search_bills",
        input.query,
        semantic.items,
        (item) => item.id,
        (item) => [item.title, item.summary].filter((value): value is string => value !== null).join("\n")
      )

      const page = paginateCappedSearchRows(
        reranked.map((item) => ({ ...item, score: item.rerankScore })),
        limit,
        offset,
        semantic.truncated
      )

      return {
        ...page,
        nextCursor:
          page.nextCursor === undefined ? undefined : encodeSearchCursor(offset + page.items.length, cursorInput),
        search: billSearchExecution(queryEmbedding.model, rerankModel, semantic.items.length),
        warnings: [
          "Approximate search within at most 1,000 nearest bill candidates. Scope filters may exclude candidates; empty results do not establish absence."
        ]
      }
    }

    const [lexical, semantic] = await Promise.all([
      this.#observeQuery("bill.search.lexical", "canonical", async () =>
        lexicalBillSearch(this.#database, { ...input, cursor: undefined, limit: candidateLimit })
      ),
      this.#observeQuery("bill.search.semantic", "canonical", async () =>
        semanticBillSearch(this.#database, {
          ...input,
          cursor: undefined,
          embedding: queryEmbedding.embedding,
          limit: candidateLimit
        })
      )
    ])

    const lexicalItems: FusedBillResult[] = lexical.items
    const semanticItems: FusedBillResult[] = semantic.items
    const lexicalById = new Map(lexicalItems.map((item) => [item.id, item]))
    const semanticById = new Map(semanticItems.map((item) => [item.id, item]))

    const candidates = reciprocalRankFusionWithScores(lexicalItems, semanticItems, candidateLimit).map((candidate) => {
      const lexicalCandidate = lexicalById.get(candidate.id)
      const semanticCandidate = semanticById.get(candidate.id)

      return {
        ...candidate,
        lexicalScore: lexicalCandidate?.lexicalScore ?? null,
        matchedFields: [
          ...new Set([...(lexicalCandidate?.matchedFields ?? []), ...(semanticCandidate?.matchedFields ?? [])])
        ],
        semanticScore: semanticCandidate?.semanticScore ?? null,
        snippet: lexicalCandidate?.snippet ?? semanticCandidate?.snippet ?? null
      }
    })

    const reranked = await this.#rerank(
      "search_bills",
      input.query,
      candidates,
      (item) => item.id,
      (item) => [item.title, item.summary].filter((value): value is string => value !== null).join("\n")
    )

    const page = paginateCappedSearchRows(
      reranked.map((item) => ({ ...item, score: item.rerankScore })),
      limit,
      offset,
      lexical.truncated || semantic.truncated
    )

    return {
      ...page,
      nextCursor:
        page.nextCursor === undefined ? undefined : encodeSearchCursor(offset + page.items.length, cursorInput),
      search: billSearchExecution(queryEmbedding.model, rerankModel, candidates.length)
    }
  }

  async getBill(lookup: BillLookup) {
    const childLimit = Math.min(Math.max(lookup.childLimit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const childOffset = decodeOffset(lookup.childCursor)

    const bill = await this.#database
      .select({
        ...getTableColumns(bills),
        sessionName: legislativeSessions.name,
        jurisdictionName: sql<
          string | null
        >`(select ${jurisdictions.name} from ${jurisdictions} where ${jurisdictions.id} = ${bills.jurisdictionId})`,
        versionCount: sql<number>`(select count(*)::integer from ${billDocuments} where ${billDocuments.billId} = ${bills.id} and ${billDocuments.classification} = 'version')`,
        sponsorName: sql<
          string | null
        >`(select ${billSponsors.name} from ${billSponsors} where ${billSponsors.billId} = ${bills.id} order by ${billSponsors.isPrimary} desc nulls last, ${billSponsors.id} limit 1)`,
        sponsorCount: sql<number>`(select count(*)::integer from ${billSponsors} where ${billSponsors.billId} = ${bills.id})`
      })
      .from(bills)
      .leftJoin(legislativeSessions, eq(bills.sessionId, legislativeSessions.id))
      .where(eq(bills.id, lookup.id))
      .limit(1)

    if (bill[0] === undefined) {
      throw new LegislationError("not_found", `Bill ${lookup.id} was not found`)
    }

    const [
      latestActions,
      statusActions,
      actions,
      sponsors,
      billVotes,
      documents,
      relations,
      linkedOrganizations,
      structuredBillAmendments,
      documentBillAmendments,
      progressActions
    ] = await Promise.all([
      this.#database
        .select({
          id: billActions.id,
          billId: billActions.billId,
          ordinal: billActions.ordinal,
          description: billActions.description,
          actionDate: billActions.actionDate,
          actionAt: billActions.actionAt,
          sourceUrl: billActions.sourceUrl
        })
        .from(billActions)
        .where(and(eq(billActions.billId, lookup.id), isNotNull(billActionTimestamp())))
        .orderBy(...billActionOrder(bill[0].upstreamIds, "desc"))
        .limit(1),
      bill[0].status === null && bill[0].upstreamIds.openstates
        ? this.#database
            .select({
              ordinal: billActions.ordinal,
              classification: billActions.classification,
              chamber: billActions.chamber
            })
            .from(billActions)
            .where(
              and(
                eq(billActions.billId, lookup.id),
                arrayOverlaps(billActions.classification, openStatesStatusClassifications)
              )
            )
            .orderBy(...billActionOrder(bill[0].upstreamIds, "desc"))
            .limit(1)
        : Promise.resolve([]),
      this.#database
        .select()
        .from(billActions)
        .where(eq(billActions.billId, lookup.id))
        .orderBy(...billActionOrder(bill[0].upstreamIds, "asc"))
        .limit(childLimit + 1)
        .offset(childOffset),
      this.#database
        .select({
          classification: billSponsors.classification,
          isPrimary: billSponsors.isPrimary,
          name: billSponsors.name,
          personId: people.id
        })
        .from(billSponsors)
        .leftJoin(people, eq(billSponsors.personId, people.id))
        .where(eq(billSponsors.billId, lookup.id))
        .orderBy(asc(billSponsors.id))
        .limit(childLimit + 1)
        .offset(childOffset),
      this.#database
        .select()
        .from(votes)
        .where(eq(votes.billId, lookup.id))
        .orderBy(asc(votes.heldAt), asc(votes.id))
        .limit(childLimit + 1)
        .offset(childOffset),
      this.#database
        .select(documentMetadataColumns)
        .from(billDocuments)
        .where(eq(billDocuments.billId, lookup.id))
        .orderBy(asc(billDocuments.documentDate), asc(billDocuments.id))
        .limit(childLimit + 1)
        .offset(childOffset),
      this.#database
        .select()
        .from(billRelations)
        .where(eq(billRelations.billId, lookup.id))
        .orderBy(asc(billRelations.relatedBillId))
        .limit(childLimit + 1)
        .offset(childOffset),
      this.#database
        .select({ link: billOrganizations, organization: organizations })
        .from(billOrganizations)
        .innerJoin(organizations, eq(billOrganizations.organizationId, organizations.id))
        .where(eq(billOrganizations.billId, lookup.id))
        .orderBy(asc(organizations.name), asc(organizations.id))
        .limit(childLimit + 1)
        .offset(childOffset),
      this.#database
        .select()
        .from(amendments)
        .where(eq(amendments.billId, lookup.id))
        .orderBy(asc(amendments.submittedDate), asc(amendments.id))
        .limit(childOffset + childLimit + 1),
      this.#database
        .select()
        .from(billDocuments)
        .where(and(eq(billDocuments.billId, lookup.id), eq(billDocuments.classification, "amendment")))
        .orderBy(asc(billDocuments.documentDate), asc(billDocuments.id))
        .limit(childOffset + childLimit + 1),
      this.#database
        .select({
          id: billActions.id,
          billId: billActions.billId,
          ordinal: billActions.ordinal,
          classification: billActions.classification,
          chamber: billActions.chamber,
          actionDate: billActions.actionDate,
          actionAt: billActions.actionAt,
          sourceUrl: billActions.sourceUrl,
          description: billActions.description
        })
        .from(billActions)
        .where(eq(billActions.billId, lookup.id))
        .orderBy(...billActionOrder(bill[0].upstreamIds, "asc"))
    ])

    const billAmendments = [
      ...structuredBillAmendments.map((amendment) => ({ ...amendment, recordType: "structured" as const })),
      ...documentBillAmendments.map((document) => projectDocumentBackedAmendment(document, bill[0].jurisdictionId))
    ]
      .sort((left, right) => amendmentSortKey(left).localeCompare(amendmentSortKey(right)))
      .slice(childOffset, childOffset + childLimit + 1)

    const truncated = [actions, sponsors, billVotes, documents, relations, linkedOrganizations, billAmendments].some(
      (collection) => collection.length > childLimit
    )

    return {
      actions: actions.slice(0, childLimit),
      amendments: billAmendments.slice(0, childLimit),
      bill: { ...bill[0], status: bill[0].status ?? openStatesBillStatus(statusActions) ?? null },
      latestAction: latestActions[0] ?? null,
      progressActions: progressActions
        .map((action) => normalizeBillAction(action, bill[0].jurisdictionId))
        .filter((action) => action.classification.some((value) => billProgressClassifications.includes(value))),
      progressTruncated: false,
      documents: documents.slice(0, childLimit),
      nextChildCursor: truncated ? encodeOffset(childOffset + childLimit) : undefined,
      organizations: linkedOrganizations.slice(0, childLimit),
      relations: relations.slice(0, childLimit),
      sponsors: sponsors.slice(0, childLimit),
      truncated,
      votes: billVotes.slice(0, childLimit),
      warnings: truncated ? ["One or more child collections have another page"] : []
    }
  }

  async getBillTimeline(lookup: EntityLookup) {
    const limit = Math.min(Math.max(lookup.limit ?? CHILD_LIMIT, 1), CHILD_LIMIT)
    const offset = decodeOffset(lookup.cursor)

    const actions = this.#database
      .select({
        date: sql<
          string | null
        >`coalesce(to_char(${billActions.actionAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), to_char(${billActions.actionDate}, 'YYYY-MM-DD'))`.as(
          "date"
        ),
        description: billActions.description,
        id: billActions.id,
        result: sql<string | null>`null`.as("result"),
        sourceUrl: billActions.sourceUrl,
        type: sql<"action" | "vote">`'action'`.as("type")
      })
      .from(billActions)
      .where(eq(billActions.billId, lookup.id))

    const rollCalls = this.#database
      .select({
        date: sql<
          string | null
        >`coalesce(to_char(${votes.heldAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), to_char(${votes.heldDate}, 'YYYY-MM-DD'))`.as(
          "date"
        ),
        description: votes.motion,
        id: votes.id,
        result: votes.result,
        sourceUrl: votes.sourceUrl,
        type: sql<"action" | "vote">`'vote'`.as("type")
      })
      .from(votes)
      .where(eq(votes.billId, lookup.id))

    const events = await this.#observeQuery("bill.timeline", "canonical", async () =>
      unionAll(actions, rollCalls)
        .orderBy(sql`date asc nulls last`, sql`id asc`)
        .limit(limit + 1)
        .offset(offset)
    )

    const truncated = events.length > limit

    return {
      billId: lookup.id,
      events: events.slice(0, limit),
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      truncated,
      warnings: []
    }
  }

  async searchBillText(
    input: PassageSearchInput & { mode?: "hybrid" | "lexical" | "semantic" }
  ): Promise<PassageSearchResultPage> {
    const mode = input.mode ?? "lexical"

    if (mode === "lexical") {
      const rankedPassageSearch = this.#rankedPassageSearch

      if (rankedPassageSearch !== undefined) {
        return await this.#observeQuery("passage.search.lexical", "passage_search", async () =>
          rankedPassageSearch.search({
            ...input,
            rankingGeneration: rankedPassageSearch.generation
          })
        )
      }

      const lexical = await this.#observeQuery("passage.search.lexical", "canonical", async () =>
        lexicalPassageSearch(this.#database, input)
      )

      return { ...lexical, search: { isReranked: false, models: [] } }
    }

    const queryEmbedding = await this.#embedQueryWithModel("search_bill_text", input.query)
    const { limit, offset } = validatePassageSearchInput(input)
    const candidateLimit = embeddingQueryRouteFor("search_bill_text").candidateLimit
    const rerankModel = embeddingQueryRouteFor("search_bill_text").rerank?.model

    if (rerankModel === undefined) {
      throw new LegislationError("dependency_unavailable", "Passage search reranking is not configured")
    }

    if (mode === "semantic") {
      const semantic = await this.#observeQuery("passage.search.semantic", "canonical", async () =>
        semanticPassageSearch(this.#database, {
          ...input,
          cursor: undefined,
          embedding: queryEmbedding.embedding,
          limit: candidateLimit
        })
      )

      const reranked = await this.#rerank(
        "search_bill_text",
        input.query,
        semantic.items,
        (item) => item.section.id,
        (item) => item.rerankText
      )

      return {
        ...passageSearchPage(reranked, limit, offset, input, semantic.truncated),
        search: passageSearchExecution(queryEmbedding.model, rerankModel, semantic.items.length)
      }
    }

    const semantic = await this.#observeQuery("passage.search.semantic", "canonical", async () =>
      semanticPassageSearch(this.#database, {
        ...input,
        cursor: undefined,
        embedding: queryEmbedding.embedding,
        limit: candidateLimit
      })
    )

    const rankedPassageSearch = this.#rankedPassageSearch

    const lexical =
      rankedPassageSearch === undefined
        ? await this.#observeQuery("passage.search.lexical", "canonical", async () =>
            lexicalPassageSearch(this.#database, { ...input, cursor: undefined, limit: candidateLimit })
          )
        : await this.#observeQuery("passage.search.lexical", "passage_search", async () =>
            rankedPassageSearch.search({
              ...input,
              cursor: undefined,
              limit: candidateLimit,
              rankingGeneration: rankedPassageSearch.generation
            })
          )

    const lexicalById = new Map(lexical.items.map((item) => [item.section.id, item]))
    const semanticById = new Map(semantic.items.map((item) => [item.section.id, item]))
    const lexicalCandidates = lexical.items.map((item) => ({ ...item, id: item.section.id }))
    const semanticCandidates = semantic.items.map((item) => ({ ...item, id: item.section.id }))

    const candidates = reciprocalRankFusionWithScores(lexicalCandidates, semanticCandidates, candidateLimit).map(
      ({ id: _id, ...item }) => {
        const lexicalCandidate = lexicalById.get(item.section.id)
        const semanticCandidate = semanticById.get(item.section.id)
        const primary = lexicalCandidate ?? semanticCandidate

        if (primary === undefined) {
          throw new LegislationError("internal", "Passage fusion lost its canonical candidate")
        }

        return {
          ...primary,
          lexicalScore: lexicalCandidate?.lexicalScore ?? null,
          matchedFields: [
            ...(lexicalCandidate?.matchedFields ?? []),
            ...(semanticCandidate === undefined ? [] : (["semantic"] as const))
          ],
          score: item.score,
          semanticScore: semanticCandidate?.semanticScore ?? null
        }
      }
    )

    const reranked = await this.#rerank(
      "search_bill_text",
      input.query,
      candidates,
      (item) => item.section.id,
      (item) => item.rerankText
    )

    return {
      ...passageSearchPage(reranked, limit, offset, input, lexical.truncated || semantic.truncated),
      search: passageSearchExecution(queryEmbedding.model, rerankModel, candidates.length)
    }
  }

  async getBillText(
    input: BillLookup & { cursor?: string; limit?: number; documentId?: string; versionCode?: string }
  ) {
    const offset = decodeOffset(input.cursor)
    const limit = Math.min(Math.max(input.limit ?? SECTION_LIMIT, 1), SECTION_LIMIT)

    const documents = await this.#database
      .select({
        ...documentMetadataColumns,
        billIdentifier: bills.identifier,
        bill: documentBillColumns,
        sectionCount: sql<number>`(select count(*)::integer from ${documentSections} where ${documentSections.documentId} = ${billDocuments.id})`
      })
      .from(billDocuments)
      .innerJoin(bills, eq(bills.id, billDocuments.billId))
      .where(
        and(
          eq(billDocuments.billId, input.id),
          input.documentId === undefined ? undefined : eq(billDocuments.id, input.documentId),
          input.versionCode === undefined ? undefined : eq(billDocuments.versionCode, input.versionCode)
        )
      )
      .orderBy(asc(billDocuments.documentDate), asc(billDocuments.id))
      .limit(2)

    if (documents[0] === undefined) {
      throw new LegislationError("not_found", "No matching bill text document was found")
    }

    if (documents.length > 1) {
      throw new LegislationError("invalid_request", "Multiple texts match. Select one exact document ID.")
    }

    if (documents[0].processingStatus !== "processed") {
      throw new LegislationError(
        documents[0].processingStatus === "failed" ? "dependency_unavailable" : "conflict",
        `Document text is ${documents[0].processingStatus}`
      )
    }

    const sections = await this.#database
      .select()
      .from(documentSections)
      .where(eq(documentSections.documentId, documents[0].id))
      .orderBy(asc(documentSections.ordinal))
      .limit(limit + 1)
      .offset(offset)

    const truncated = sections.length > limit

    return {
      billId: input.id,
      document: documents[0],
      nextCursor: truncated ? encodeOffset(offset + limit) : undefined,
      sections: sections.slice(0, limit),
      truncated
    }
  }

  async compareBillVersions(input: VersionComparisonInput) {
    const request = parseDocumentComparisonRequest({
      billId: input.billId,
      leftDocumentId: input.documentIds[0],
      rightDocumentId: input.documentIds[1],
      limit: input.limit,
      cursor: input.cursor
    })

    return createDocumentComparisonPage(await readDocumentDiff(this.#database, request), request)
  }

  async findRelatedBills(input: EntityLookup & { classification?: string; mode?: "lexical" | "semantic" }) {
    const classification = BILL_RELATION_CLASSIFICATIONS.find((value) => value === input.classification)

    if (input.classification !== undefined && classification === undefined) {
      throw new LegislationError("invalid_request", "Unknown bill relationship classification")
    }

    await assertBillRelatedParentExists(this.#database, input.id)

    const page = await listBillRelatedBills(this.#database, {
      billId: input.id,
      classifications: classification ? [classification] : undefined,
      cursor: input.cursor,
      limit: input.limit,
      mode: input.mode === "semantic" ? "similar" : "explicit"
    })

    return {
      ...page,
      items: page.items.map((item) => ({
        bill: item.bill,
        classification: item.relationship?.classification ?? "semantic",
        method: item.relationship ? "explicit" : "semantic",
        similarity: item.similarityScore
      }))
    }
  }

  async #embedQueryWithModel(
    tool: EmbeddingSearchTool,
    query: string
  ): Promise<{ embedding: number[]; model: string }> {
    if (this.#retrievalClient === undefined) {
      throw new LegislationError("dependency_unavailable", "Semantic search is not configured")
    }

    const route = embeddingQueryRouteFor(tool)
    let response: Awaited<ReturnType<RetrievalModelClient["embed"]>>

    try {
      response = await this.#retrievalClient.embed(route.queryEmbeddingProduct, [query])
    } catch (error) {
      if (error instanceof LegislationError) {
        throw error
      }

      throw new LegislationError("dependency_unavailable", "Semantic search is temporarily unavailable", {
        cause: error
      })
    }

    const embedding = response.embeddings[0]

    if (embedding === undefined) {
      throw new LegislationError("dependency_unavailable", "Embedding provider returned no query vector")
    }

    return { embedding, model: response.model }
  }

  async #rerank<Item>(
    tool: EmbeddingSearchTool,
    query: string,
    items: Item[],
    identify: (item: Item) => string,
    text: (item: Item) => string
  ): Promise<Array<Item & { rerankScore: number }>> {
    if (items.length === 0) {
      return []
    }

    if (this.#retrievalClient === undefined) {
      throw new LegislationError("dependency_unavailable", "Reranking is not configured")
    }

    let reranked: Awaited<ReturnType<RetrievalModelClient["rerank"]>>

    try {
      reranked = await this.#retrievalClient.rerank(
        tool,
        query,
        items.map((item) => ({ id: identify(item), text: text(item) }))
      )
    } catch (error) {
      if (error instanceof LegislationError) {
        throw error
      }

      throw new LegislationError("dependency_unavailable", "Reranking is temporarily unavailable", { cause: error })
    }

    const byId = new Map(items.map((item) => [identify(item), item]))

    return reranked.flatMap((candidate) => {
      const item = byId.get(candidate.id)

      return item === undefined ? [] : [{ ...item, rerankScore: candidate.relevanceScore }]
    })
  }
}
