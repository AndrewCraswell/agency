import type { LegislationDatabase } from "@repo/legislation-core/database/database"
import {
  legislativeTerms,
  organizationMemberships,
  organizations,
  people,
  personAliases,
  personDetails,
  personExternalIdentifiers,
  personJurisdictions,
  syncCheckpoints
} from "@repo/legislation-core/database/schema/schema"
import type { JsonFields } from "@repo/legislation-core/input"
import { and, eq, inArray, sql } from "drizzle-orm"
import { z } from "zod"
import type { EntitySnapshot } from "../ingestion/entity-snapshot.js"
import { observeCanonicalSnapshot, type CanonicalSnapshotChangeInput } from "./changes.js"

type OrganizationMembershipInsert = typeof organizationMemberships.$inferInsert

type OrganizationMembershipRow = typeof organizationMemberships.$inferSelect

function uniqueById<T extends { id: string }>(values: readonly T[]): T[] {
  return [...new Map(values.map((value) => [value.id, value])).values()]
}

function membershipContinuityKey(
  membership: Pick<OrganizationMembershipInsert, "id" | "legislativeSessionId" | "organizationId" | "sourceId">
): string {
  const sourceIdentity = membership.sourceId?.trim() || membership.id

  return `${membership.organizationId}\u0000${membership.legislativeSessionId ?? ""}\u0000${sourceIdentity}`
}

export function resolveMembershipTenures(
  incomingMemberships: readonly OrganizationMembershipInsert[],
  existingMemberships: readonly Pick<
    OrganizationMembershipRow,
    | "id"
    | "organizationId"
    | "legislativeSessionId"
    | "sourceId"
    | "isActive"
    | "endedReason"
    | "tenureOrdinal"
    | "detectedStartDate"
    | "effectiveStartDate"
    | "effectiveEndDate"
    | "lastObservedDate"
  >[],
  options: Readonly<{ observationOnly?: boolean }> = {}
): OrganizationMembershipInsert[] {
  const incomingKeys = new Set<string>()
  const existingByKey = new Map<string, (typeof existingMemberships)[number][]>()

  for (const membership of existingMemberships) {
    const key = membershipContinuityKey(membership)
    const group = existingByKey.get(key) ?? []
    group.push(membership)
    existingByKey.set(key, group)
  }

  return incomingMemberships.map((membership) => {
    const key = membershipContinuityKey(membership)

    if (incomingKeys.has(key)) {
      throw new Error(
        `Entity snapshot contains duplicate membership source identity ${membership.sourceId ?? membership.id}`
      )
    }

    incomingKeys.add(key)

    const history = existingByKey.get(key) ?? []

    if (
      options.observationOnly === true &&
      history.length > 0 &&
      !history.some((existing) => existing.isActive === true)
    ) {
      throw new Error("A membership observation cannot reopen ended history or establish a return tenure")
    }

    if (
      membership.endedReason === "historical_at_first_observation" &&
      (history.length > 1 || history.some((existing) => existing.endedReason !== "historical_at_first_observation"))
    ) {
      throw new Error("Historical first observation conflicts with previously observed membership history")
    }

    const activeTenures = history.filter((existing) => existing.isActive === true)

    if (activeTenures.length > 1) {
      throw new Error(
        `Entity snapshot found multiple active tenures for membership ${membership.sourceId ?? membership.id}`
      )
    }

    const continuableTenure =
      membership.endedReason === "historical_at_first_observation"
        ? history.find((existing) => existing.endedReason === "historical_at_first_observation")
        : (activeTenures[0] ??
          history
            .filter((existing) => existing.endedReason === "congress_ended")
            .sort((left, right) => right.tenureOrdinal - left.tenureOrdinal)[0])

    if (continuableTenure !== undefined) {
      return {
        ...membership,
        detectedStartDate: continuableTenure.detectedStartDate ?? membership.detectedStartDate,
        effectiveEndDate: membership.effectiveEndDate ?? continuableTenure.effectiveEndDate,
        effectiveStartDate: membership.effectiveStartDate ?? continuableTenure.effectiveStartDate,
        id: continuableTenure.id,
        lastObservedDate: membership.lastObservedDate ?? continuableTenure.lastObservedDate,
        tenureOrdinal: continuableTenure.tenureOrdinal
      }
    }

    const tenureOrdinal = history.reduce((maximum, existing) => Math.max(maximum, existing.tenureOrdinal), 0) + 1

    return {
      ...membership,
      id: tenureOrdinal === 1 ? membership.id : `${membership.id}:tenure:${tenureOrdinal}`,
      tenureOrdinal
    }
  })
}

export async function replaceEntitySnapshot(
  database: LegislationDatabase,
  jurisdictionId: string,
  snapshot: EntitySnapshot,
  options: Readonly<{
    checkpoint?: { source: string; stream: string; cursor: JsonFields }
    enforceObservationOrder?: boolean
    membershipDetectionDate?: string
    membershipSessionId?: string
    organizationSourceProvider?: string
    organizationObservationOnly?: boolean
    preserveExistingOrganizations?: boolean
    preserveUnobservedOrganizations?: boolean
    preserveUnobservedPeople?: boolean
    protectTermHistory?: boolean
    replaceOrganizations?: boolean
    replacePeople?: boolean
    statementTimeoutMs?: number
  }> = {}
): Promise<void> {
  const personValues = uniqueById(snapshot.people)

  if (
    options.statementTimeoutMs !== undefined &&
    (!Number.isSafeInteger(options.statementTimeoutMs) ||
      options.statementTimeoutMs < 1000 ||
      options.statementTimeoutMs > 60000)
  ) {
    throw new Error("Snapshot statement timeout must be between 1000 and 60000 milliseconds")
  }

  const organizationValues = uniqueById(snapshot.organizations)
  const termValues = uniqueById(snapshot.terms)
  const incomingMembershipValues = uniqueById(snapshot.memberships)

  if (
    options.organizationObservationOnly === true &&
    (organizationValues.some((organization) => organization.membershipRelationsComplete === true) ||
      incomingMembershipValues.some(
        (membership) =>
          membership.isActive !== true || (membership.endedReason !== null && membership.endedReason !== undefined)
      ))
  ) {
    throw new Error("Organization observations cannot assert complete rosters or membership departures")
  }

  if (options.membershipDetectionDate !== undefined && !isIsoDate(options.membershipDetectionDate)) {
    throw new Error("Membership detection date must use YYYY-MM-DD")
  }

  if (options.membershipSessionId?.trim().length === 0) {
    throw new Error("Membership session ID must not be empty")
  }

  if (options.organizationSourceProvider?.trim().length === 0) {
    throw new Error("Organization source provider must not be empty")
  }

  if (
    options.organizationSourceProvider !== undefined &&
    organizationValues.some((organization) => organization.sourceProvider !== options.organizationSourceProvider)
  ) {
    throw new Error("Provider-scoped organization replacement cannot contain another provider")
  }

  if (
    options.replaceOrganizations === false &&
    (organizationValues.length > 0 || incomingMembershipValues.length > 0)
  ) {
    throw new Error("A people-only entity snapshot cannot contain organizations or memberships")
  }

  if (
    options.replacePeople === false &&
    (personValues.length > 0 ||
      termValues.length > 0 ||
      snapshot.personAliases.length > 0 ||
      snapshot.personAliasPersonIds.length > 0 ||
      (snapshot.personDetails?.length ?? 0) > 0 ||
      (snapshot.personDetailPersonIds?.length ?? 0) > 0 ||
      (snapshot.personExternalIdentifiers?.length ?? 0) > 0 ||
      (snapshot.personJurisdictions?.length ?? 0) > 0 ||
      (snapshot.activeTermPersonIds?.length ?? 0) > 0 ||
      (snapshot.termPersonIds?.length ?? 0) > 0)
  ) {
    throw new Error("An organization-only entity snapshot cannot contain people or terms")
  }

  const personAliasPersonIds = [...new Set(snapshot.personAliasPersonIds)]
  const personAliasValues = snapshot.personAliases
  const personAliasSourceProvider = snapshot.personAliasSourceProvider ?? "openstates"
  const personDetailPersonIds = [...new Set(snapshot.personDetailPersonIds ?? [])]
  const personDetailSourceProvider = snapshot.personDetailSourceProvider
  const personDetailValues = snapshot.personDetails ?? []
  const personExternalIdentifierValues = snapshot.personExternalIdentifiers ?? []
  const personJurisdictionValues = snapshot.personJurisdictions ?? []
  const activeTermPersonIds = [...new Set(snapshot.activeTermPersonIds ?? [])]
  const termPersonIds = [...new Set(snapshot.termPersonIds ?? [])]
  const termSourceProvider = snapshot.termSourceProvider

  if ((activeTermPersonIds.length > 0 || termPersonIds.length > 0) && termSourceProvider === undefined) {
    throw new Error("Term replacement requires a source provider")
  }

  const observationSchema = z.object({ retrievedAt: z.iso.datetime({ offset: true }), revision: z.string().min(1) })

  const observation =
    options.enforceObservationOrder === true ? observationSchema.parse(options.checkpoint?.cursor) : undefined

  await database.transaction(async (transaction) => {
    if (options.statementTimeoutMs !== undefined) {
      await transaction.execute(sql`select set_config('statement_timeout', ${String(options.statementTimeoutMs)}, true),
        set_config('lock_timeout', '10000', true), set_config('idle_in_transaction_session_timeout', '120000', true)`)
    }

    if (observation !== undefined && options.checkpoint !== undefined) {
      const checkpoint = options.checkpoint
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["entity-observation", checkpoint.source, checkpoint.stream])}, 0))`
      )

      const previous = await transaction
        .select({ cursor: syncCheckpoints.cursor })
        .from(syncCheckpoints)
        .where(and(eq(syncCheckpoints.source, checkpoint.source), eq(syncCheckpoints.stream, checkpoint.stream)))
        .limit(1)

      if (previous[0]) {
        const retained = observationSchema.parse(previous[0].cursor)
        const delta = Date.parse(observation.retrievedAt) - Date.parse(retained.retrievedAt)

        if (delta < 0 || (delta === 0 && observation.revision !== retained.revision)) {
          throw new Error("Entity observation is older than the checkpoint or conflicts at the same observation time")
        }
      }
    }

    if (options.protectTermHistory === true) {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`people-history:${jurisdictionId}`}, 0))`
      )

      if (termValues.length > 0) {
        const existing = await transaction
          .select()
          .from(legislativeTerms)
          .where(
            inArray(
              legislativeTerms.id,
              termValues.map((term) => term.id)
            )
          )

        const incoming = new Map(termValues.map((term) => [term.id, term]))

        if (
          existing.some(
            (term) =>
              term.endDate !== null &&
              (incoming.get(term.id)?.endDate === null ||
                incoming.get(term.id)?.endDate === undefined ||
                incoming.get(term.id)?.isActive === true)
          )
        ) {
          throw new Error("An ended legislative term cannot be reactivated by a history import")
        }
      }
    }

    const replacedOrganizationIds =
      options.replaceOrganizations === false ||
      options.organizationObservationOnly === true ||
      options.preserveUnobservedOrganizations === true
        ? []
        : await transaction
            .select({ id: organizations.id })
            .from(organizations)
            .where(
              options.organizationSourceProvider === undefined
                ? eq(organizations.jurisdictionId, jurisdictionId)
                : and(
                    eq(organizations.jurisdictionId, jurisdictionId),
                    eq(organizations.sourceProvider, options.organizationSourceProvider)
                  )
            )

    if (options.replacePeople !== false && options.preserveUnobservedPeople !== true) {
      await transaction
        .update(people)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(people.jurisdictionId, jurisdictionId), sql`${people.sourceId} is not null`))
      await transaction
        .update(legislativeTerms)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(legislativeTerms.jurisdictionId, jurisdictionId))
    }

    if (
      options.replaceOrganizations !== false &&
      options.preserveExistingOrganizations !== true &&
      options.preserveUnobservedOrganizations !== true &&
      options.organizationObservationOnly !== true
    ) {
      await transaction
        .update(organizations)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          options.organizationSourceProvider === undefined
            ? eq(organizations.jurisdictionId, jurisdictionId)
            : and(
                eq(organizations.jurisdictionId, jurisdictionId),
                eq(organizations.sourceProvider, options.organizationSourceProvider)
              )
        )
    }

    if (personValues.length > 0) {
      await transaction
        .insert(people)
        .values(personValues)
        .onConflictDoUpdate({
          set: {
            familyName: sql`excluded.family_name`,
            givenName: sql`excluded.given_name`,
            inOfficeSinceYear: sql`excluded.in_office_since_year`,
            isActive: sql`excluded.is_active`,
            jurisdictionId: sql`excluded.jurisdiction_id`,
            name: sql`excluded.name`,
            party: sql`excluded.party`,
            provenanceComplete: sql`excluded.provenance_complete`,
            sourceId: sql`excluded.source_id`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            updatedAt: new Date(),
            upstreamIds: sql`${people.upstreamIds} || excluded.upstream_ids`
          },
          target: people.id
        })
    }

    if (personAliasPersonIds.length > 0) {
      await transaction
        .delete(personAliases)
        .where(
          and(
            inArray(personAliases.personId, personAliasPersonIds),
            eq(personAliases.sourceProvider, personAliasSourceProvider)
          )
        )
    }

    if (personAliasValues.length > 0) {
      await transaction
        .insert(personAliases)
        .values(personAliasValues)
        .onConflictDoUpdate({
          set: {
            name: sql`excluded.name`,
            provenanceComplete: sql`excluded.provenance_complete`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            updatedAt: new Date()
          },
          target: [personAliases.personId, personAliases.sourceIdentity]
        })
    }

    if (personDetailPersonIds.length > 0 && personDetailSourceProvider !== undefined) {
      await transaction
        .delete(personDetails)
        .where(
          and(
            inArray(personDetails.personId, personDetailPersonIds),
            eq(personDetails.sourceProvider, personDetailSourceProvider)
          )
        )
      await transaction
        .delete(personExternalIdentifiers)
        .where(
          and(
            inArray(personExternalIdentifiers.personId, personDetailPersonIds),
            eq(personExternalIdentifiers.sourceProvider, personDetailSourceProvider)
          )
        )
      await transaction
        .delete(personJurisdictions)
        .where(
          and(
            inArray(personJurisdictions.personId, personDetailPersonIds),
            eq(personJurisdictions.sourceProvider, personDetailSourceProvider)
          )
        )
    }

    for (const [sourceProvider, values] of groupedBySourceProvider(personDetailValues)) {
      await transaction
        .insert(personDetails)
        .values(values)
        .onConflictDoUpdate({
          set: {
            imageUrl: sql`excluded.image_url`,
            officialUrl: sql`excluded.official_url`,
            provenanceComplete: sql`excluded.provenance_complete`,
            publicEmail: sql`excluded.public_email`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            updatedAt: new Date()
          },
          target: personDetails.personId,
          where: eq(personDetails.sourceProvider, sourceProvider)
        })
    }

    if (personExternalIdentifierValues.length > 0) {
      await transaction
        .insert(personExternalIdentifiers)
        .values(personExternalIdentifierValues)
        .onConflictDoUpdate({
          set: {
            provenanceComplete: sql`excluded.provenance_complete`,
            scheme: sql`excluded.scheme`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            updatedAt: new Date(),
            value: sql`excluded.value`
          },
          target: [personExternalIdentifiers.personId, personExternalIdentifiers.sourceIdentity]
        })
    }

    if (personJurisdictionValues.length > 0) {
      await transaction
        .insert(personJurisdictions)
        .values(personJurisdictionValues)
        .onConflictDoUpdate({
          set: {
            provenanceComplete: sql`excluded.provenance_complete`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            updatedAt: new Date()
          },
          target: [personJurisdictions.personId, personJurisdictions.jurisdictionId, personJurisdictions.sourceIdentity]
        })
    }

    if (termPersonIds.length > 0 && termSourceProvider !== undefined) {
      await transaction
        .delete(legislativeTerms)
        .where(
          and(
            inArray(legislativeTerms.personId, termPersonIds),
            eq(legislativeTerms.sourceProvider, termSourceProvider)
          )
        )
    }

    if (activeTermPersonIds.length > 0 && termSourceProvider !== undefined) {
      await transaction
        .delete(legislativeTerms)
        .where(
          and(
            inArray(legislativeTerms.personId, activeTermPersonIds),
            eq(legislativeTerms.sourceProvider, termSourceProvider),
            eq(legislativeTerms.isActive, true)
          )
        )
    }

    const writtenOrganizationIds = new Set<string>()

    if (organizationValues.length > 0) {
      const writtenOrganizations = await transaction
        .insert(organizations)
        .values(organizationValues)
        .onConflictDoUpdate({
          set: {
            chamber: sql`excluded.chamber`,
            childRelationsComplete: sql`excluded.child_relations_complete`,
            classification: sql`excluded.classification`,
            description: sql`excluded.description`,
            detailFactsComplete: sql`excluded.detail_facts_complete`,
            isActive: sql`excluded.is_active`,
            jurisdictionId: sql`excluded.jurisdiction_id`,
            membershipRelationsComplete: sql`excluded.membership_relations_complete`,
            name: sql`excluded.name`,
            parentOrganizationId: sql`excluded.parent_organization_id`,
            publicContactAddress: sql`excluded.public_contact_address`,
            publicContactEmail: sql`excluded.public_contact_email`,
            publicContactPhone: sql`excluded.public_contact_phone`,
            provenanceComplete: sql`excluded.provenance_complete`,
            sourceId: sql`excluded.source_id`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            termsOfReference: sql`excluded.terms_of_reference`,
            updatedAt: new Date(),
            // A full entity snapshot is authoritative for its Open States parent graph.
            // Replacing this object clears a now-resolved raw parent identity rather
            // than retaining it beside the canonical FK indefinitely.
            upstreamIds: sql`excluded.upstream_ids`,
            websiteUrl: sql`excluded.website_url`
          },
          target: organizations.id,
          ...(options.preserveExistingOrganizations === true && { setWhere: sql`false` })
        })
        .returning({ id: organizations.id })

      for (const organization of writtenOrganizations) {
        writtenOrganizationIds.add(organization.id)
      }
    }

    for (let offset = 0; offset < termValues.length; offset += 1_000) {
      await transaction
        .insert(legislativeTerms)
        .values(termValues.slice(offset, offset + 1_000))
        .onConflictDoUpdate({
          set: {
            chamber: sql`excluded.chamber`,
            district: sql`excluded.district`,
            endDate: sql`excluded.end_date`,
            endYear: sql`excluded.end_year`,
            isActive: sql`excluded.is_active`,
            officeTitle: sql`excluded.office_title`,
            organizationId: sql`excluded.organization_id`,
            party: sql`excluded.party`,
            provenanceComplete: sql`excluded.provenance_complete`,
            role: sql`excluded.role`,
            sourceId: sql`excluded.source_id`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            startDate: sql`excluded.start_date`,
            startYear: sql`excluded.start_year`,
            updatedAt: new Date()
          },
          target: legislativeTerms.id
        })
    }

    const organizationIds = organizationValues.map((organization) => organization.id)

    const completeMembershipOrganizationIds = [
      ...new Set([
        ...organizationValues
          .filter((organization) => organization.membershipRelationsComplete === true)
          .map((organization) => organization.id),
        ...(options.organizationSourceProvider === undefined ? [] : replacedOrganizationIds.map(({ id }) => id))
      ])
    ]

    let membershipValues = incomingMembershipValues

    if (organizationIds.length > 0) {
      await transaction
        .select({ id: organizations.id })
        .from(organizations)
        .where(inArray(organizations.id, organizationIds))
        .for("update")

      const existingMembershipValues = await transaction
        .select()
        .from(organizationMemberships)
        .where(inArray(organizationMemberships.organizationId, organizationIds))

      membershipValues = resolveMembershipTenures(incomingMembershipValues, existingMembershipValues, {
        observationOnly: options.organizationObservationOnly
      })
    }

    if (completeMembershipOrganizationIds.length > 0) {
      await transaction
        .update(organizationMemberships)
        .set({
          ...(options.membershipDetectionDate !== undefined && {
            detectedEndDate: sql`coalesce(${organizationMemberships.detectedEndDate}, ${options.membershipDetectionDate})`,
            endedReason: "roster_removal_detected" as const
          }),
          isActive: false,
          updatedAt: new Date()
        })
        .where(
          and(
            inArray(organizationMemberships.organizationId, completeMembershipOrganizationIds),
            options.membershipSessionId === undefined
              ? undefined
              : eq(organizationMemberships.legislativeSessionId, options.membershipSessionId)
          )
        )
    }

    // A complete federal directory exceeds PostgreSQL's 65,535 bind parameters.
    // Keep all batches in this snapshot transaction so partial imports cannot escape.
    for (let offset = 0; offset < membershipValues.length; offset += 1_000) {
      await transaction
        .insert(organizationMemberships)
        .values(membershipValues.slice(offset, offset + 1_000))
        .onConflictDoUpdate({
          set: {
            classification: sql`excluded.classification`,
            detectedEndDate: sql`excluded.detected_end_date`,
            detectedStartDate: sql`excluded.detected_start_date`,
            effectiveEndDate: sql`excluded.effective_end_date`,
            effectiveStartDate: sql`excluded.effective_start_date`,
            endedReason: sql`excluded.ended_reason`,
            isActive: sql`excluded.is_active`,
            label: sql`excluded.label`,
            lastObservedDate: sql`excluded.last_observed_date`,
            legislativeSessionId: sql`excluded.legislative_session_id`,
            organizationId: sql`excluded.organization_id`,
            personId: sql`excluded.person_id`,
            provenanceComplete: sql`excluded.provenance_complete`,
            rank: sql`excluded.rank`,
            role: sql`excluded.role`,
            sourceId: sql`excluded.source_id`,
            sourceIsOfficial: sql`excluded.source_is_official`,
            sourceProvider: sql`excluded.source_provider`,
            sourceRetrievedAt: sql`excluded.source_retrieved_at`,
            sourceUpdatedAt: sql`excluded.source_updated_at`,
            sourceUrl: sql`excluded.source_url`,
            tenureOrdinal: sql`excluded.tenure_ordinal`,
            title: sql`excluded.title`,
            updatedAt: new Date()
          },
          target: organizationMemberships.id
        })
    }

    const observations: CanonicalSnapshotChangeInput[] = []

    for (const person of personValues) {
      observations.push({
        source: person,
        fields: {
          familyName: person.familyName,
          givenName: person.givenName,
          isActive: person.isActive,
          name: person.name,
          party: person.party
        },
        jurisdictionId,
        personId: person.id,
        recordId: person.id,
        recordType: "person",
        sourceUpdatedAt: person.sourceUpdatedAt ?? undefined
      })
    }

    for (const organization of organizationValues) {
      if (options.preserveExistingOrganizations === true && !writtenOrganizationIds.has(organization.id)) {
        continue
      }

      observations.push({
        source: organization,
        fields: {
          chamber: organization.chamber,
          childRelationsComplete: organization.childRelationsComplete,
          classification: organization.classification,
          description: organization.description,
          detailFactsComplete: organization.detailFactsComplete,
          isActive: organization.isActive,
          membershipRelationsComplete: organization.membershipRelationsComplete,
          name: organization.name,
          parentOrganizationId: organization.parentOrganizationId,
          publicContactAddress: organization.publicContactAddress,
          publicContactEmail: organization.publicContactEmail,
          publicContactPhone: organization.publicContactPhone,
          termsOfReference: organization.termsOfReference,
          websiteUrl: organization.websiteUrl
        },
        jurisdictionId,
        organizationId: organization.id,
        recordId: organization.id,
        recordType: "organization",
        sourceUpdatedAt: organization.sourceUpdatedAt ?? undefined
      })
    }

    for (const membership of membershipValues) {
      observations.push({
        source: membership,
        fields: {
          classification: membership.classification,
          detectedEndDate: membership.detectedEndDate,
          detectedStartDate: membership.detectedStartDate,
          effectiveEndDate: membership.effectiveEndDate,
          effectiveStartDate: membership.effectiveStartDate,
          endedReason: membership.endedReason,
          isActive: membership.isActive,
          lastObservedDate: membership.lastObservedDate,
          legislativeSessionId: membership.legislativeSessionId,
          rank: membership.rank,
          title: membership.title
        },
        changeType: "relationship-change",
        organizationId: membership.organizationId,
        personId: membership.personId,
        recordId: membership.id,
        recordType: "organization-membership"
      })
    }

    await observeCanonicalSnapshot(transaction, observations)

    if (options.checkpoint !== undefined) {
      await transaction
        .insert(syncCheckpoints)
        .values({
          ...options.checkpoint,
          watermark: new Date()
        })
        .onConflictDoUpdate({
          target: [syncCheckpoints.source, syncCheckpoints.stream],
          set: { cursor: options.checkpoint.cursor, watermark: new Date(), updatedAt: new Date() }
        })
    }
  })
}

function groupedBySourceProvider<T extends { sourceProvider?: string | null }>(values: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>()

  for (const value of values) {
    const sourceProvider = value.sourceProvider

    if (sourceProvider === undefined || sourceProvider === null || sourceProvider.trim().length === 0) {
      throw new Error("Canonical person detail requires a source provider")
    }

    const group = groups.get(sourceProvider) ?? []
    group.push(value)
    groups.set(sourceProvider, group)
  }

  return groups
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsed = new Date(`${value}T00:00:00Z`)

  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}
