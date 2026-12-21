import type { legislativeTerms, people, personAliases } from "@repo/legislation-core/database/schema/schema"
import {
  jurisdictionId,
  legislativeSessionId,
  organizationId,
  organizationMembershipId
} from "@repo/legislation-core/domain/identifiers"
import type { EntitySnapshot } from "../entity-snapshot.js"
import type { GovInfoDirectoryPackage } from "./committee-directory-client.js"
import type {
  CongressionalChamber,
  GovInfoCommitteeMember,
  GovInfoCommitteeRecord
} from "./committee-directory-parser.js"
import { reviewedHistoricalAssignments } from "./committee-historical-assignments.js"
import { reviewedGovInfoAnnotations, reviewedGovInfoIdentities } from "./committee-reviewed-identities.js"

type PersonRow = Pick<typeof people.$inferSelect, "familyName" | "givenName" | "id" | "name">

type AliasRow = Pick<typeof personAliases.$inferSelect, "name" | "personId"> & {
  state?: string
  chamber?: CongressionalChamber
}

type TermRow = Pick<typeof legislativeTerms.$inferSelect, "chamber" | "district" | "isActive" | "personId" | "sourceId">

export interface GovInfoPersonCatalog {
  aliases: readonly AliasRow[]
  people: readonly PersonRow[]
  terms: readonly TermRow[]
}

export interface GovInfoCommitteeNormalizationResult {
  snapshot: EntitySnapshot
  unmatched: ReadonlyArray<Readonly<{ chamber: CongressionalChamber; name: string; organization: string }>>
  quarantined: ReadonlyArray<
    Readonly<{
      chamber: CongressionalChamber
      name: string
      organization: string
      reason: "source_term_contradiction"
      personId: string
    }>
  >
}

/** Maps a complete Directory edition onto existing Congress.gov person identities. */
export function normalizeGovInfoCommitteeDirectory(
  records: readonly GovInfoCommitteeRecord[],
  directoryPackage: GovInfoDirectoryPackage,
  catalog: GovInfoPersonCatalog,
  retrievedAt: Date
): GovInfoCommitteeNormalizationResult {
  const people = buildPersonIndex(catalog, directoryPackage.congress, directoryPackage.issuedAt.getUTCFullYear())
  const reviewed = reviewedGovInfoIdentities(records, directoryPackage, catalog)
  const annotations = reviewedGovInfoAnnotations(directoryPackage, reviewed)
  const historical = reviewedHistoricalAssignments(records, directoryPackage, catalog)

  const organizations = records.map((record) => {
    const sourceId = organizationSourceId(record)

    return {
      chamber: record.chamber,
      childRelationsComplete: true,
      classification: record.classification,
      detailFactsComplete: true,
      id: organizationId("govinfo", sourceId),
      isActive: true,
      jurisdictionId: jurisdictionId("us"),
      membershipRelationsComplete: true,
      name: record.name,
      parentOrganizationId:
        record.parentName === undefined
          ? null
          : organizationId(
              "govinfo",
              organizationSourceId({ chamber: record.chamber, classification: "committee", name: record.parentName })
            ),
      provenanceComplete: true,
      sourceId,
      sourceIsOfficial: true,
      sourceProvider: "govinfo",
      sourceRetrievedAt: retrievedAt,
      sourceUpdatedAt: directoryPackage.lastModified,
      sourceUrl: directoryPackage.sourceUrl.href,
      upstreamIds: { govinfo: `${directoryPackage.packageId}:${sourceId}` }
    }
  })

  const memberships: EntitySnapshot["memberships"] = []
  const sessionId = legislativeSessionId("us", String(directoryPackage.congress))
  const unmatched: GovInfoCommitteeNormalizationResult["unmatched"][number][] = []
  const quarantined: GovInfoCommitteeNormalizationResult["quarantined"][number][] = []

  for (const record of records) {
    const canonicalOrganizationId = organizationId("govinfo", organizationSourceId(record))

    for (const member of record.members) {
      // Reviewed against the printed 117th roster and Bioguide U000039:
      // Udall's Senate service ended January 3, 2021. Never infer a replacement.
      if (
        directoryPackage.packageId === "CDIR-2022-10-26" &&
        directoryPackage.congress === 117 &&
        record.chamber === "upper" &&
        record.classification === "committee" &&
        record.name === "Appropriations" &&
        record.parentName === undefined &&
        member.chamber === "upper" &&
        member.name === "Tom Udall" &&
        member.state === "NM" &&
        member.district === undefined &&
        member.note === undefined &&
        (member.role === undefined || member.role === "member")
      ) {
        quarantined.push({
          chamber: member.chamber,
          name: member.name,
          organization: record.name,
          reason: "source_term_contradiction",
          personId: "person:congress:u000039"
        })
        continue
      }

      const matches = matchingPeople(
        { ...member, name: crossCheckedPrintedName(member, records, directoryPackage) },
        people
      )

      const reviewedMatch = historical.get(member) ?? reviewed.get(member)

      if (reviewedMatch !== undefined && matches.size === 1 && !matches.has(reviewedMatch)) {
        throw new Error(`GovInfo strict identity conflicts with reviewed identity for ${member.name}`)
      }

      let match: string | undefined

      if (matches.size === 1) {
        match = [...matches][0]
      } else if (matches.size === 0) {
        match = reviewedMatch
      }

      if (match === undefined) {
        unmatched.push({ chamber: record.chamber, name: member.name, organization: record.name })
        continue
      }

      const sourceId = `${directoryPackage.congress}:${organizationSourceId(record)}:${match}`
      const annotation = annotations.get(member)
      memberships.push({
        classification: "member",
        detectedStartDate: historical.has(member) ? null : dateOnly(directoryPackage.issuedAt),
        detectedEndDate: null,
        endedReason: historical.has(member) ? "historical_at_first_observation" : null,
        id: organizationMembershipId(canonicalOrganizationId, match, sourceId),
        isActive: !historical.has(member),
        label: annotation?.label ?? member.note ?? member.role ?? "member",
        lastObservedDate: historical.has(member) ? null : dateOnly(directoryPackage.issuedAt),
        legislativeSessionId: sessionId,
        organizationId: canonicalOrganizationId,
        personId: match,
        provenanceComplete: true,
        role: annotation?.role ?? member.role ?? "member",
        sourceId,
        sourceIsOfficial: true,
        sourceProvider: "govinfo",
        sourceRetrievedAt: retrievedAt,
        sourceUpdatedAt: directoryPackage.lastModified,
        sourceUrl: directoryPackage.sourceUrl.href,
        title: annotation?.role ?? member.role ?? null
      })
    }
  }

  if (quarantined.length > 1) {
    throw new Error("GovInfo reviewed Udall quarantine changed cardinality; source review is required")
  }

  for (const organization of organizations) {
    if (
      quarantined.some((entry) => entry.chamber === organization.chamber && entry.organization === organization.name)
    ) {
      organization.membershipRelationsComplete = false
    }
  }

  return {
    snapshot: {
      memberships,
      organizations,
      personAliasPersonIds: [],
      personAliases: [],
      people: [],
      terms: []
    },
    unmatched,
    quarantined
  }
}

/** Correct only printed artifacts corroborated by another roster in the same edition. */
function crossCheckedPrintedName(
  member: GovInfoCommitteeMember,
  records: readonly GovInfoCommitteeRecord[],
  directory: GovInfoDirectoryPackage
): string {
  const reviewed108 =
    directory.congress === 108 &&
    ["CDIR-2003-07-11", "CDIR-2003-11-01", "CDIR-2004-01-01", "CDIR-2004-08-01"].includes(directory.packageId)

  const reviewed109 = directory.congress === 109 && ["CDIR-2005-07-11", "CDIR-2006-09-01"].includes(directory.packageId)

  if ((reviewed109 || (reviewed108 && member.name === "Eni Faleomaveaga")) && member.chamber === "lower") {
    const correction = new Map([
      ["Eni Faleomaveaga", { name: "Eni F.H. Faleomavaega", state: "AS" }],
      ["Willliam Jefferson", { name: "William J. Jefferson", state: "LA" }]
    ]).get(member.name)

    const corroborators = records
      .flatMap((record) => record.members)
      .filter((candidate) => candidate.name === correction?.name)

    if (
      correction?.state === member.state &&
      corroborators.length > 0 &&
      corroborators.every((candidate) => candidate.state === member.state && candidate.chamber === "lower")
    ) {
      return correction.name
    }
  }

  if (
    ["CDIR-2007-08-09", "CDIR-2008-08-01"].includes(directory.packageId) &&
    directory.congress === 110 &&
    member.chamber === "lower" &&
    member.state === "PR" &&
    normalizeName(member.name) === "louis g fortuno"
  ) {
    const corroboration = records
      .flatMap((record) => record.members)
      .find(
        (candidate) =>
          candidate.chamber === "lower" &&
          candidate.state === "PR" &&
          normalizeName(candidate.name) === "luis g fortuno"
      )

    if (corroboration !== undefined) {
      return corroboration.name
    }
  }

  if (
    ["CDIR-2018-07-27", "CDIR-2018-10-01"].includes(directory.packageId) &&
    directory.congress === 115 &&
    member.chamber === "upper"
  ) {
    const correction = new Map([
      ["Benajmin L. Cardin", { name: "Benjamin L. Cardin", state: "MD" }],
      ["Thom Tills", { name: "Thom Tillis", state: "NC" }]
    ]).get(member.name)

    if (
      correction?.state === member.state &&
      records.some((record) =>
        record.members.some(
          (candidate) =>
            candidate.name === correction.name && candidate.state === member.state && candidate.chamber === "upper"
        )
      )
    ) {
      return correction.name
    }
  }

  if (directory.packageId === "CDIR-2022-10-26" && directory.congress === 117) {
    const suffix = `, ${member.state}`

    if (member.name.endsWith(suffix)) {
      const name = member.name.slice(0, -suffix.length)

      if (
        records.some((record) =>
          record.members.some(
            (candidate) =>
              candidate.name === name && candidate.state === member.state && candidate.chamber === member.chamber
          )
        )
      ) {
        return name
      }
    }
  }

  if (directory.packageId !== "CDIR-2024-04-25" || directory.congress !== 118 || member.chamber !== "lower") {
    return member.name
  }

  const corrections = new Map([
    ["Paul P. Sarbanes", { name: "John P. Sarbanes", state: "MD", district: "3" }],
    ["Debbie Pingell", { name: "Debbie Dingell", state: "MI", district: "6" }],
    ["Vicente Gonzales", { name: "Vicente Gonzalez", state: "TX", district: "34" }],
    ["Garret Graves T4", { name: "Garret Graves", state: "LA", district: "6" }],
    ["Lori Chaves-DeRemer", { name: "Lori Chavez-DeRemer", state: "OR", district: "5" }]
  ])

  const correction = corrections.get(member.name)

  if (correction === undefined || correction.state !== member.state || correction.district !== member.district) {
    return member.name
  }

  const corroborated = records.some((record) =>
    record.members.some(
      (candidate) =>
        candidate.chamber === "lower" &&
        candidate.name === correction.name &&
        candidate.state === correction.state &&
        candidate.district === correction.district
    )
  )

  return corroborated ? correction.name : member.name
}

interface IndexedPerson {
  chamber: CongressionalChamber
  names: Set<string>
  scopedNames: { names: Set<string>; state: string }[]
  personId: string
}

function buildPersonIndex(catalog: GovInfoPersonCatalog, congress: number, editionYear: number): IndexedPerson[] {
  const aliasesByPerson = new Map<string, string[]>()

  for (const alias of catalog.aliases) {
    if (alias.state !== undefined || alias.chamber !== undefined) {
      continue
    }

    const aliases = aliasesByPerson.get(alias.personId) ?? []
    aliases.push(alias.name)
    aliasesByPerson.set(alias.personId, aliases)
  }

  const peopleById = new Map(catalog.people.map((person) => [person.id, person]))

  return catalog.terms.flatMap((term) => {
    const person = peopleById.get(term.personId)
    const chamber = canonicalChamber(term.chamber)

    if (person === undefined || chamber === undefined || !termAppliesToCongress(term, congress, editionYear)) {
      return []
    }

    const names = [
      person.name,
      // GovInfo prints the senator's preferred first name; Congress.gov uses Thomas.
      ...(person.id === "person:congress:t000476" ? ["Thom Tillis"] : []),
      person.givenName !== null && person.familyName !== null ? `${person.givenName} ${person.familyName}` : undefined,
      ...(aliasesByPerson.get(person.id) ?? [])
    ]

    return [
      {
        chamber,
        names: new Set(names.flatMap((name) => (name === undefined ? [] : nameVariants(name)))),
        scopedNames: catalog.aliases.flatMap((alias) =>
          alias.personId === person.id && alias.state !== undefined && alias.chamber === chamber
            ? [{ names: new Set(scopedSourceNameVariants(alias.name)), state: alias.state }]
            : []
        ),
        personId: person.id
      }
    ]
  })
}

function matchingPeople(member: GovInfoCommitteeMember, people: readonly IndexedPerson[]): Set<string> {
  // Directory district annotations contain typos and Congress.gov omits some at-large
  // districts. Require a unique full-name identity within the Congress and chamber.
  const names = nameVariants(member.name)

  const scopedMatches = new Set(
    people
      .filter(
        (person) =>
          person.chamber === member.chamber &&
          person.scopedNames.some(
            (alias) => alias.state === member.state && names.some((name) => alias.names.has(name))
          )
      )
      .map((person) => person.personId)
  )

  if (scopedMatches.size > 0) {
    return scopedMatches
  }

  const matches = new Set(
    people
      .filter((person) => person.chamber === member.chamber && names.some((name) => person.names.has(name)))
      .map((person) => person.personId)
  )

  return matches
}

function termAppliesToCongress(term: TermRow, congress: number, editionYear: number): boolean {
  if (term.sourceId?.startsWith(`${congress}:`) !== true) {
    return false
  }

  // Canonical source IDs retain Congress.gov's term years. A future start
  // cannot support this edition; unknown years and same-year ties stay ambiguous.
  const years = /^\d+:(?:upper|lower):(\d{4}):(?:\d{4}|current)$/.exec(term.sourceId)

  return years === null || Number(years[1]) <= editionYear
}

function nameVariants(value: string): string[] {
  const withoutNickname = value
    .replaceAll(/\s+(?:["“][^"”]+["”]|[‘’]{2}[^‘’]+[‘’]{2}|\([^()]+\))\s*/g, " ")
    .replace(/,+$/, "")

  const withoutSuffix = withoutNickname.replace(/,?\s+(jr\.?|sr\.?|ii|iii|iv)$/i, "")
  const normalized = normalizeName(withoutSuffix)
  const comma = withoutSuffix.split(",").map((part) => part.trim())

  return [...new Set([normalized, ...(comma.length === 2 ? [normalizeName(`${comma[1]} ${comma[0]}`)] : [])])]
}

/** Keep explicit source names, optionally omitting intervening initials, a dotted
 * leading initial, or using an explicit nickname with its unchanged surname. These variants are
 * accepted only for unique same-state/chamber source IDs; never guess nicknames.
 */
function scopedSourceNameVariants(value: string): string[] {
  // First-name-order metadata only: reject surname-first commas and prose.
  // Keep compound surnames and printed suffixes together after the nickname.
  const explicit =
    /^[\p{L}\p{M}.'’ -]+?\s+(?:"([\p{L}\p{M}'’-]+)"|“([\p{L}\p{M}'’-]+)”|\(([\p{L}\p{M}'’-]+)\))\s+([\p{L}\p{M}.'’ -]+(?:,\s*(?:Jr\.?|Sr\.?|II|III|IV))?)$/u.exec(
      value.trim()
    )

  const nickname = explicit?.[1] ?? explicit?.[2] ?? explicit?.[3]
  const surname = explicit?.[4]
  const explicitNames = nickname === undefined || surname === undefined ? [] : nameVariants(`${nickname} ${surname}`)

  // Preserve all spelled-out names. Only raw first-name-order metadata with a
  // literal dotted initial and at least two remaining full tokens qualifies.
  const withoutLeadingInitial = /^[A-Za-z]\.\s+([\p{L}][\p{L}\p{M}'’-]+(?:\s+[\p{L}][\p{L}\p{M}'’-]+)+)$/u.exec(
    value.trim()
  )?.[1]

  const leadingInitialNames =
    withoutLeadingInitial === undefined || /(?:^|\s)(?:jr|sr|ii|iii|iv)$/i.test(withoutLeadingInitial)
      ? []
      : nameVariants(withoutLeadingInitial)

  return [
    ...new Set(
      [...nameVariants(value), ...explicitNames, ...leadingInitialNames].flatMap((name) => [
        name,
        name.replace(/^(\S+) (?:[a-z] )+(.+)$/, "$1 $2")
      ])
    )
  ]
}

function normalizeName(value: string): string {
  return (
    value
      // PDF text may emit a spacing acute accent separately (Luja´n).
      // Remove it before NFKD expands it into a space and combining mark.
      .replaceAll("\u00b4", "")
      // A detached spacing tilde can separate the letters in Fortun˜ o.
      .replaceAll(/([A-Za-z])\u02dc\s*(?=[A-Za-z])/g, "$1")
      .replaceAll("\u0131", "i")
      .normalize("NFKD")
      .replaceAll(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replaceAll(/[^a-z0-9 ]/g, " ")
      .replaceAll(/\s+/g, " ")
      .trim()
  )
}

function canonicalChamber(value: string | null): CongressionalChamber | undefined {
  return value === "lower" || value === "upper" ? value : undefined
}

function organizationSourceId(
  record: Pick<GovInfoCommitteeRecord, "chamber" | "classification" | "name" | "parentName">
): string {
  return [record.chamber, record.classification, record.parentName, record.name]
    .filter((value): value is string => value !== undefined)
    .map((value) =>
      value
        .normalize("NFKC")
        .trim()
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    )
    .join(":")
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10)
}
