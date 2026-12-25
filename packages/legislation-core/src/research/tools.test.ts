import assert from "node:assert/strict"
import type { JsonFields, JsonValue } from "@repo/legislation-core/input"
import { isDataObject } from "@repo/legislation-core/input"
import { isString } from "es-toolkit"
import { describe, expect, it, vi } from "vite-plus/test"
import { z } from "zod"
import { LegislationError } from "../domain/errors"
import { createLogger } from "../observability/logger"
import type { Telemetry } from "../observability/telemetry"
import { describeAnalytics } from "./analytics-catalog"
import { prepareResultPage, researchResultByteLimit } from "./result-pages"
import { createLegislationResearchTools, type LegislationQueryApi } from "./tools"

const logger = createLogger({ level: "error", service: "research-test", write: () => undefined })

function service(): LegislationQueryApi {
  const empty = async () => ({ items: [] })

  return {
    compareBillVersions: empty,
    findRelatedBills: empty,
    getAmendment: empty,
    getBill: vi.fn<NonNullable<LegislationQueryApi["getBill"]>>(async () => ({})),
    getBillVotes: empty,
    getBillText: empty,
    getBillTimeline: empty,
    getEvent: empty,
    getOrganization: empty,
    getPerson: empty,
    getSupportingMaterial: empty,
    getVote: empty,
    searchAmendments: empty,
    searchBills: vi.fn<NonNullable<LegislationQueryApi["searchBills"]>>(empty),
    searchBillText: empty,
    searchChanges: vi.fn<NonNullable<LegislationQueryApi["searchChanges"]>>(empty),
    searchEvents: vi.fn<NonNullable<LegislationQueryApi["searchEvents"]>>(empty),
    searchOrganizations: empty,
    searchPeople: empty,
    searchSupportingMaterials: empty,
    searchVotes: vi.fn<NonNullable<LegislationQueryApi["searchVotes"]>>(empty)
  }
}

function definition(api: LegislationQueryApi, name: string) {
  const tool = createLegislationResearchTools(api, logger).find((item) => item.name === name)
  assert.ok(tool)

  return tool
}

describe("shared research definitions", () => {
  it("lets dependency-owned deadlines govern work beyond the former registry timer", async () => {
    vi.useFakeTimers()

    try {
      const pending = Promise.withResolvers<{ items: [] }>()
      const api = { ...service(), searchBills: () => pending.promise }
      const result = definition(api, "search_bills").execute({ query: "student privacy" })
      await vi.advanceTimersByTimeAsync(31_000)
      pending.resolve({ items: [] })
      await expect(result).resolves.not.toMatchObject({ isError: true })
    } finally {
      vi.useRealTimers()
    }
  })
  it("registers bounded legal passage tools only for an authorized legal service", async () => {
    const versionId = "00000000-0000-4000-8000-000000000001"
    const editionId = "00000000-0000-4000-8000-000000000002"
    const passageId = "a".repeat(64)
    const listLegalPassages = vi.fn<NonNullable<LegislationQueryApi["listLegalPassages"]>>(async () => ({ data: [] }))
    const getLegalPassage = vi.fn<NonNullable<LegislationQueryApi["getLegalPassage"]>>(async () => ({ data: {} }))
    const api = { ...service(), canReadLegalText: () => true, listLegalPassages, getLegalPassage }
    await definition(api, "list_legal_passages").execute({ versionId, editionId })
    await definition(api, "get_legal_passage").execute({ passageId, editionId })
    expect(listLegalPassages).toHaveBeenCalledWith({ versionId, editionId, limit: 10 })
    expect(getLegalPassage).toHaveBeenCalledWith({ passageId, editionId })
    expect(createLegislationResearchTools({ ...api, canReadLegalText: () => false }, logger)).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "list_legal_passages" })])
    )
  })

  it("preserves supporting-material organization, session and date scope", async () => {
    const searchSupportingMaterials = vi.fn<LegislationQueryApi["searchSupportingMaterials"]>(async () => ({
      items: []
    }))

    const input = {
      query: "report",
      organizationId: "organization:us:one",
      sessionIds: ["session:us:116"],
      documentFrom: "2019-01-01",
      documentTo: "2020-12-31"
    }

    await definition({ ...service(), searchSupportingMaterials }, "search_supporting_materials").execute(input)
    expect(searchSupportingMaterials).toHaveBeenCalledWith({ ...input, mode: "lexical" })
  })
  it("applies a passage's selected bill and document classification at the service boundary", async () => {
    const searchBillText = vi.fn<LegislationQueryApi["searchBillText"]>(async () => ({ items: [] }))
    await definition({ ...service(), searchBillText }, "search_bill_text").execute({
      query: "working group",
      billId: "bill:ca:20232024:ab:2652",
      classifications: ["version"]
    })
    expect(searchBillText).toHaveBeenCalledWith(
      expect.objectContaining({ billIds: ["bill:ca:20232024:ab:2652"], documentClassifications: ["version"] })
    )
  })
  it("forwards historical membership filters and comparison pagination", async () => {
    const getMemberships = vi.fn<NonNullable<LegislationQueryApi["getMemberships"]>>(async () => ({ items: [] }))
    const compareBillVersions = vi.fn<LegislationQueryApi["compareBillVersions"]>(async () => ({ changes: [] }))
    const api = { ...service(), getMemberships, compareBillVersions }
    await definition(api, "get_memberships").execute({
      personId: "person:us:one",
      from: "2019-01-01",
      to: "2020-12-31",
      isCurrent: false
    })
    expect(getMemberships).toHaveBeenCalledWith({
      personId: "person:us:one",
      from: "2019-01-01",
      to: "2020-12-31",
      isCurrent: false
    })
    await definition(api, "compare_bill_versions").execute({
      billId: "bill:us:116:hr:1",
      documentIds: ["left", "right"],
      limit: 1
    })
    expect(compareBillVersions).toHaveBeenCalledWith({
      billId: "bill:us:116:hr:1",
      documentIds: ["left", "right"],
      limit: 1,
      cursor: undefined
    })
  })
  it("registers analytical discovery and executes validated analytical plans", async () => {
    const analyzeLegislation = vi.fn<NonNullable<LegislationQueryApi["analyzeLegislation"]>>(async () => ({
      rows: [{ total: 3 }]
    }))

    const api = {
      ...service(),
      analyzeLegislation,
      describeAnalytics: async (datasets?: string[]) => describeAnalytics(datasets)
    }

    const catalog = await definition(api, "describe_analytics").execute({ datasets: ["bills"] })
    expect(catalog).toHaveProperty("structuredContent.data.details.0.name", "bills")

    const result = await definition(api, "analyze_legislation").execute({
      dataset: "bills",
      metrics: [{ name: "total", operation: "countDistinct", field: "id" }]
    })

    expect(result).toHaveProperty("structuredContent.data.rows.0.total", 3)
    expect(analyzeLegislation).toHaveBeenCalledWith(expect.objectContaining({ dataset: "bills", limit: 20 }))
    expect(definition(api, "analyze_legislation").annotations?.readOnlyHint).toBe(true)
  })
  it("reports validation, execution, and handled batch failures", async () => {
    const reportFailure = vi.fn<NonNullable<Telemetry["reportFailure"]>>()

    const telemetry: Telemetry = {
      reportFailure,
      observe: async (_name, _metadata, operation) => await operation(),
      shutdown: async () => undefined
    }

    const api = {
      ...service(),
      getBill: async () => {
        throw new LegislationError("not_found", "Missing record")
      }
    }

    const tools = createLegislationResearchTools(api, logger, telemetry)
    await tools.find((tool) => tool.name === "get_bill")!.execute({ id: "invalid" })
    await tools.find((tool) => tool.name === "get_bill")!.execute({ id: "bill:us:116:hr:1" })
    await tools.find((tool) => tool.name === "get_bills")!.execute({ ids: ["bill:us:116:hr:1"] })
    expect(reportFailure.mock.calls.map((call) => call[1].stage)).toEqual(["validation", "execution", "batch-item"])
  })
  it("exposes discovered scope and collection continuations without dropping inputs", async () => {
    const read = vi.fn<(input: Readonly<JsonFields>) => Promise<{ items: JsonValue[] }>>(async () => ({
      items: []
    }))

    const api = { ...service(), listSessions: read, getMemberships: read, getSupportingMaterial: read }

    const cases = [
      { name: "list_sessions", selection: { jurisdictionId: "jurisdiction:us", limit: 2 }, cursor: "page" },
      { name: "get_memberships", selection: { personId: "person:congress:one", limit: 3 }, cursor: "members" },
      { name: "get_supporting_material", selection: { id: "material:congress:one", limit: 4 }, cursor: "sections" }
    ]

    for (const { name, selection, cursor } of cases) {
      const page = prepareResultPage(name, selection, { items: [], nextCursor: cursor }, 0)
      assert.ok(page && isDataObject(page) && !Array.isArray(page))
      await definition(api, name).execute({ ...selection, cursor: page.nextCursor })
    }

    expect(read.mock.calls.map((call) => call[0])).toEqual([
      { jurisdictionId: "jurisdiction:us", cursor: "page", limit: 2 },
      { personId: "person:congress:one", cursor: "members", limit: 3 },
      { id: "material:congress:one", cursor: "sections", limit: 4 }
    ])
  })
  it("reports wrapped SQL timeouts without exposing database internals", async () => {
    const api = service()
    const error = new Error("private SQL", { cause: Object.assign(new Error("private SQL"), { code: "57014" }) })

    const tool = definition(
      {
        ...api,
        searchBills: async () => {
          throw error
        }
      },
      "search_bills"
    )

    const result = await tool.execute({ query: "HR 1" })
    expect(result).toHaveProperty("isError", true)
    const failure = JSON.parse(result.content[0]!.text)
    expect(failure).toMatchObject({ error: "dependency_unavailable", retryable: true })
    expect(failure.message).toContain("timed out")
    expect(failure.message).not.toContain("private SQL")
  })

  it("reports invalid tool inputs as invalid requests", async () => {
    const result = await definition(service(), "get_bill").execute({ id: "H.R. 1" })
    expect(JSON.parse(result.content[0]!.text)).toMatchObject({ error: "invalid_request" })
  })

  it.each(["get_person", "get_organization"])("rejects unsupported child limits for %s", async (name) => {
    const read = vi.fn<LegislationQueryApi["getPerson"]>(async () => ({ items: [] }))
    const api = { ...service(), getPerson: read, getOrganization: read }
    const id = name === "get_person" ? "person:us:one" : "organization:us:one"
    await definition(api, name).execute({ id })
    expect(read).toHaveBeenCalledWith({ id })
    expect(await definition(api, name).execute({ id, limit: 101 })).toHaveProperty("isError", true)
    expect(read).toHaveBeenCalledOnce()
  })

  it.each(["get_vote", "get_votes", "get_bill_votes"])("pages every position losslessly for %s", async (name) => {
    const positions = Array.from({ length: 430 }, (_, index) => ({
      person: { id: `person:us:${index}`, name: `Member ${index}`, biography: "x".repeat(900) },
      position: { sourceIdentity: String(index), option: index === 0 ? "no" : "yes" }
    }))

    const detail = { vote: { id: "vote:us:roll-1", yesCount: 429, noCount: 1 }, positions }

    const api = {
      ...service(),
      getVote: vi.fn<NonNullable<LegislationQueryApi["getVote"]>>(async () => detail),
      getBillVotes: vi.fn<NonNullable<LegislationQueryApi["getBillVotes"]>>(async () => ({
        items: [detail],
        truncated: false
      }))
    }

    const tool = definition(api, name)
    let selection: JsonFields = { billId: "bill:us:115:hr:699", limit: 25 }

    if (name === "get_vote") {
      selection = { id: "vote:us:roll-1" }
    }

    if (name === "get_votes") {
      selection = { ids: ["vote:us:roll-1"] }
    }

    let cursor: JsonValue | undefined
    const collected: unknown[] = []
    let pages = 0

    do {
      const result = await tool.execute({ ...selection, cursor })
      assert.ok("structuredContent" in result)
      const data = result.structuredContent.data
      assert.ok(data && isDataObject(data) && !Array.isArray(data))
      expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(180000)
      let page = data

      if (name !== "get_vote") {
        assert.ok(Array.isArray(data.items))
        const entry = data.items[0]
        assert.ok(entry && isDataObject(entry) && !Array.isArray(entry))
        const nested = name === "get_votes" ? entry.data : entry
        assert.ok(nested && isDataObject(nested) && !Array.isArray(nested))
        page = nested
      }

      assert.ok(Array.isArray(page.positions))
      expect(page.positionOffset).toBe(collected.length)
      expect(page.vote).toEqual(detail.vote)
      collected.push(...page.positions)
      cursor = data.nextCursor
      pages++
      assert.ok(pages < 10)
    } while (cursor)

    expect(pages).toBeGreaterThan(1)
    expect(collected).toEqual(positions)
  })

  it("bounds person previews while preserving identity, coverage and usable collection handoffs", async () => {
    const person = { id: "person:congress:d000617", name: "Suzan DelBene", sourceUrl: "https://example.gov/person" }
    const terms = Array.from({ length: 20 }, (_, index) => ({ id: `term:${index}`, officeTitle: "Representative" }))

    const memberships = Array.from({ length: 20 }, (_, index) => ({
      membership: { id: `membership:${index}`, sourceUrl: "https://example.gov/membership" },
      organization: { id: `organization:congress:${index}`, description: "x".repeat(12000) }
    }))

    const sponsoredBills = Array.from({ length: 20 }, (_, index) => ({
      bill: { id: `bill:us:119:hr:${index + 1}`, title: `Bill ${index}`, summary: "x".repeat(10000) }
    }))

    const data = {
      person,
      terms,
      termsTruncated: true,
      memberships: { items: memberships, nextCursor: "members-page", truncated: true, warnings: ["Source coverage"] },
      sponsoredBills: { items: sponsoredBills, nextCursor: "bills-page", truncated: true },
      truncated: true
    }

    const getPerson = vi.fn<LegislationQueryApi["getPerson"]>(async () => data)
    const getMemberships = vi.fn<NonNullable<LegislationQueryApi["getMemberships"]>>(async () => ({ items: [] }))
    const getSponsoredBills = vi.fn<NonNullable<LegislationQueryApi["getSponsoredBills"]>>(async () => ({ items: [] }))

    const readRecordCollection = vi.fn<NonNullable<LegislationQueryApi["readRecordCollection"]>>(async () => ({
      items: []
    }))

    const api = { ...service(), getPerson, getMemberships, getSponsoredBills, readRecordCollection }
    const result = await definition(api, "get_person").execute({ id: person.id })
    assert.ok("structuredContent" in result)
    const preview = result.structuredContent.data
    assert.ok(preview && isDataObject(preview) && !Array.isArray(preview))
    expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(researchResultByteLimit)
    expect(preview.person).toEqual(person)
    expect(preview.truncated).toBe(true)
    expect(preview.termsTruncated).toBe(true)
    assert.ok(Array.isArray(preview.terms))
    expect(preview.terms.length).toBeLessThan(terms.length)
    expect(preview.memberships).toMatchObject({ truncated: true, warnings: ["Source coverage"] })
    expect(preview.memberships).not.toHaveProperty("nextCursor")
    expect(preview.sponsoredBills).not.toHaveProperty("nextCursor")
    const handoffs = preview.continuations
    assert.ok(handoffs && isDataObject(handoffs) && !Array.isArray(handoffs))

    for (const handoff of Object.values(handoffs)) {
      assert.ok(handoff && isDataObject(handoff) && !Array.isArray(handoff))
      assert.ok(isString(handoff.tool))
      await definition(api, handoff.tool).execute(handoff.input)
    }

    expect(getPerson).toHaveBeenCalledExactlyOnceWith({ id: person.id })
    expect(getMemberships).toHaveBeenCalledExactlyOnceWith({ personId: person.id })
    expect(getSponsoredBills).toHaveBeenCalledExactlyOnceWith({ id: person.id })
    expect(readRecordCollection).toHaveBeenCalledExactlyOnceWith({ collection: "person-terms", recordId: person.id })
    expect(data.memberships.items).toEqual(memberships)
    expect(data.memberships.nextCursor).toBe("members-page")
  })

  it("permits an identity-only preview and losslessly continues oversized person identity", async () => {
    const person = { id: "person:congress:m001111", name: "Patty Murray", sourceUrl: "https://example.gov/person" }

    const data = {
      person,
      terms: [{ id: "term:one", sourceText: "x".repeat(researchResultByteLimit) }],
      memberships: { items: [], truncated: false },
      sponsoredBills: { items: [], truncated: false },
      truncated: false
    }

    const result = await definition({ ...service(), getPerson: async () => data }, "get_person").execute({
      id: person.id
    })

    expect(result).toHaveProperty("structuredContent.data.terms", [])
    expect(result).toHaveProperty("structuredContent.data.termsTruncated", true)
    expect(result).toHaveProperty("structuredContent.data.truncated", true)
    expect(result).toHaveProperty("structuredContent.data.person", person)

    const oversizedTool = definition(
      {
        ...service(),
        getPerson: async () => ({ ...data, person: { ...person, biography: "x".repeat(researchResultByteLimit) } })
      },
      "get_person"
    )

    const oversized = await oversizedTool.execute({ id: person.id })
    expect(oversized).toHaveProperty("structuredContent.data.partialResult.textOffset", 0)
    assert.ok("structuredContent" in oversized)
    const firstPage = oversized.structuredContent.data
    assert.ok(firstPage && isDataObject(firstPage) && !Array.isArray(firstPage))
    const continued = await oversizedTool.execute({ id: person.id, cursor: firstPage.nextCursor })
    expect(continued).toHaveProperty("structuredContent.data.partialResult.textOffset", 10000)
  })

  it("reconstructs an oversized singleton through registry cursors without passing them to its query", async () => {
    const id = "amendment:us:one"

    const source = {
      amendment: {
        id,
        title: "Source amendment",
        sourceUrl: "https://example.gov/amendment",
        description: "Exact 🙂 source text.\n".repeat(12000)
      }
    }

    const getAmendment = vi.fn<LegislationQueryApi["getAmendment"]>(async () => source)
    const tool = definition({ ...service(), getAmendment }, "get_amendment")
    let cursor: JsonValue | undefined
    let text = ""
    let pages = 0

    do {
      const result = await tool.execute({ id, cursor })
      assert.ok("structuredContent" in result)
      expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(researchResultByteLimit)
      const data = result.structuredContent.data
      assert.ok(data && isDataObject(data) && !Array.isArray(data))
      const fragment = data.partialResult
      assert.ok(fragment && isDataObject(fragment) && !Array.isArray(fragment))
      assert.ok(isString(fragment.text))
      expect(fragment.textOffset).toBe(text.length)
      text += fragment.text
      cursor = data.nextCursor
      expect(fragment.nextTextOffset).toBe(cursor ? text.length : null)
      expect(++pages).toBeLessThan(100)
    } while (cursor)

    expect(JSON.parse(text)).toEqual(source)
    expect(pages).toBeGreaterThan(1)
    expect(getAmendment.mock.calls).toEqual(Array.from({ length: pages }, () => [{ id }]))
  })

  it("rejects vote continuation after source data or selection changes", async () => {
    const detail = {
      vote: { id: "vote:us:roll-1" },
      positions: Array.from({ length: 30 }, (_, index) => ({ sourceIdentity: String(index), text: "x".repeat(1000) }))
    }

    const api = { ...service(), getVote: vi.fn<NonNullable<LegislationQueryApi["getVote"]>>(async () => detail) }
    const tool = definition(api, "get_vote")
    const measure = (data: JsonValue) => Buffer.byteLength(JSON.stringify({ data, attribution: "x".repeat(160000) }))
    const first = await tool.execute({ id: "vote:us:roll-1" }, measure)
    assert.ok("structuredContent" in first)
    const data = first.structuredContent.data
    assert.ok(data && isDataObject(data) && !Array.isArray(data))
    assert.ok(isString(data.nextCursor))
    const scoped = JSON.parse(Buffer.from(data.nextCursor.slice("research-cursor:".length), "base64url").toString())
    const cursor = JSON.parse(Buffer.from(scoped.upstream.slice("research-page:".length), "base64url").toString())
    delete cursor.snapshot
    scoped.upstream = `research-page:${Buffer.from(JSON.stringify(cursor)).toString("base64url")}`
    const missingSnapshot = `research-cursor:${Buffer.from(JSON.stringify(scoped)).toString("base64url")}`
    expect(await tool.execute({ id: "vote:us:roll-1", cursor: missingSnapshot }, measure)).toHaveProperty(
      "isError",
      true
    )
    expect(await tool.execute({ id: "vote:us:other", cursor: data.nextCursor }, measure)).toHaveProperty(
      "isError",
      true
    )
    detail.positions.reverse()
    expect(await tool.execute({ id: "vote:us:roll-1", cursor: data.nextCursor }, measure)).toHaveProperty(
      "isError",
      true
    )
  })
  it.each([
    { name: "search_bills", collection: "items", selection: { query: "housing" } },
    { name: "get_bill_text", collection: "sections", selection: { id: "bill:us:119:hr:1" } },
    { name: "get_bill_timeline", collection: "events", selection: { id: "bill:us:119:hr:1" } },
    { name: "get_supporting_material", collection: "sections", selection: { id: "material:us:one" } }
  ])("applies consumer sizing to $name without losing records", async ({ name, collection, selection }) => {
    const records = Array.from({ length: 5 }, (_, index) => ({ id: String(index), text: "x".repeat(10000) }))

    const read = vi.fn<
      () => Promise<{
        [x: string]: boolean | { id: string; text: string }[] | null
        nextCursor: null
        truncated: boolean
      }>
    >(async () => ({ [collection]: records, nextCursor: null, truncated: false }))

    const tool = definition(
      { ...service(), searchBills: read, getBillText: read, getBillTimeline: read, getSupportingMaterial: read },
      name
    )

    const measure = (data: JsonValue) => Buffer.byteLength(JSON.stringify({ data, attribution: "x".repeat(160000) }))
    const collected: unknown[] = []
    let cursor: JsonValue | undefined
    let pages = 0

    do {
      const result = await tool.execute({ ...selection, cursor }, measure)
      assert.ok("structuredContent" in result)
      const data = result.structuredContent.data
      assert.ok(data && isDataObject(data) && !Array.isArray(data))
      const items = data[collection]
      assert.ok(Array.isArray(items))
      expect(measure(data)).toBeLessThanOrEqual(researchResultByteLimit)
      collected.push(...items)
      cursor = data.nextCursor
      expect(++pages).toBeLessThanOrEqual(records.length)
    } while (cursor)

    expect(collected).toEqual(records)
    expect(pages).toBeGreaterThan(1)
    expect(read).toHaveBeenCalledTimes(pages)
  })
  it.each([
    { name: "get_bill_timeline", collection: "events", id: "bill:us:119:hr:1" },
    { name: "get_supporting_material", collection: "sections", id: "material:us:one" }
  ])("preserves metadata and upstream pages when $name exceeds the raw budget", async ({ name, collection, id }) => {
    const records = [0, 1, 2].map((ordinal) => ({
      ordinal,
      text: "x".repeat(100000),
      sourceUrl: "https://example.gov"
    }))

    const metadata = { billId: "bill:us:119:hr:1", warnings: ["Source coverage"] }

    const readPage = async (input: { cursor?: string }) => ({
      ...metadata,
      [collection]: input.cursor === "upstream" ? records.slice(2) : records.slice(0, 2),
      ...(input.cursor === "upstream" ? { truncated: false } : { nextCursor: "upstream", truncated: true })
    })

    const read = vi.fn<typeof readPage>(readPage)

    const api = { ...service(), getBillTimeline: read, getSupportingMaterial: read }
    const tool = definition(api, name)
    const collected: unknown[] = []
    let cursor: JsonValue | undefined
    let pages = 0

    do {
      const result = await tool.execute({ id, limit: 2, cursor })
      assert.ok("structuredContent" in result)
      const data = result.structuredContent.data
      assert.ok(data && isDataObject(data) && !Array.isArray(data))
      const records = data[collection]
      assert.ok(Array.isArray(records))
      expect(data).toMatchObject(metadata)
      expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(researchResultByteLimit)
      collected.push(...records)
      cursor = data.nextCursor

      if (pages === 0) {
        assert.ok("isError" in (await tool.execute({ id, limit: 1, cursor })))
        const other = name === "get_bill_timeline" ? "get_supporting_material" : "get_bill_timeline"
        assert.ok(
          "isError" in
            (await definition(api, other).execute({
              id: other === "get_bill_timeline" ? metadata.billId : "material:us:one",
              limit: 2,
              cursor
            }))
        )
      }

      expect(++pages).toBeLessThanOrEqual(3)
    } while (cursor)

    expect(collected).toEqual(records)
    expect(read).toHaveBeenCalledTimes(3)
    expect(read).toHaveBeenLastCalledWith({ id, limit: 2, cursor: "upstream" })

    const oversized = vi.fn<() => Promise<{ [x: string]: { text: string }[] }>>(async () => ({
      [collection]: [{ text: "x".repeat(researchResultByteLimit) }]
    }))

    const partial = await definition(
      { ...service(), getBillTimeline: oversized, getSupportingMaterial: oversized },
      name
    ).execute({ id })

    expect(partial).toHaveProperty("structuredContent.data.partial", true)
    expect(partial).toHaveProperty("structuredContent.data.nextCursor")
  })

  it.each([
    {
      name: "get_organization",
      root: "organization",
      key: "children",
      collection: "organization-children",
      id: "organization:us:one"
    },
    { name: "get_event", root: "event", key: "agendaItems", collection: "meeting-agenda", id: "event:us:one" },
    {
      name: "get_supporting_material",
      root: "material",
      key: "links",
      collection: "material-links",
      id: "material:us:one"
    }
  ])("bounds $name previews and retains supported collection handoffs", async ({ name, root, key, collection, id }) => {
    const identity = { id, name: "Source record", sourceUrl: "https://example.gov/record" }
    const records = [0, 1].map((index) => ({ id: String(index), text: "x".repeat(100000) }))
    const data = { [root]: identity, [key]: records, warnings: ["Partial upstream coverage"], truncated: false }
    const read = vi.fn<() => Promise<typeof data>>(async () => data)

    const readRecordCollection = vi.fn<NonNullable<LegislationQueryApi["readRecordCollection"]>>(async () => ({
      items: []
    }))

    const api = {
      ...service(),
      getOrganization: read,
      getEvent: read,
      getSupportingMaterial: read,
      readRecordCollection
    }

    const tool = definition(api, name)
    const result = await tool.execute({ id })
    assert.ok("structuredContent" in result)
    const preview = result.structuredContent.data
    assert.ok(preview && isDataObject(preview) && !Array.isArray(preview))
    expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(researchResultByteLimit)
    expect(preview[root]).toEqual(identity)
    expect(preview[key]).toEqual(records.slice(0, 1))
    expect(preview[`${key}Truncated`]).toBe(true)
    expect(preview.truncated).toBe(true)
    expect(preview.warnings).toEqual(data.warnings)
    const handoffs = preview.continuations
    assert.ok(handoffs && isDataObject(handoffs) && !Array.isArray(handoffs))
    const handoff = handoffs[key]
    assert.ok(handoff && isDataObject(handoff) && !Array.isArray(handoff) && isString(handoff.tool))
    await definition(api, handoff.tool).execute(handoff.input)
    expect(readRecordCollection).toHaveBeenCalledExactlyOnceWith({ collection, recordId: id })
    expect(data[key]).toEqual(records)

    const identityOnly = await tool.execute({ id }, (value) =>
      Buffer.byteLength(JSON.stringify({ data: value, attribution: "x".repeat(170000) }))
    )

    expect(identityOnly).toHaveProperty(`structuredContent.data.${key}`, [])
    const failure = await tool.execute({ id }, () => researchResultByteLimit + 1)
    expect(failure).toHaveProperty("isError", true)
    expect(JSON.parse(failure.content[0]!.text)).toMatchObject({ error: "payload_too_large", retryable: false })
  })

  it("jointly sizes material links and section pages without losing a section or source metadata", async () => {
    const material = { id: "material:us:one", sourceUrl: "https://example.gov/report" }
    const sections = [0, 1].map((index) => ({ id: `section:${index}`, text: "x".repeat(100000) }))
    const links = [{ billId: "bill:us:119:hr:1", title: "x".repeat(100000) }]
    const data = { material, sections, links, truncated: false }
    const getSupportingMaterial = vi.fn<NonNullable<LegislationQueryApi["getSupportingMaterial"]>>(async () => data)
    const tool = definition({ ...service(), getSupportingMaterial }, "get_supporting_material")
    const collected: unknown[] = []
    let cursor: JsonValue | undefined
    let pages = 0

    do {
      const result = await tool.execute({ id: material.id, cursor })
      assert.ok("structuredContent" in result)
      const page = result.structuredContent.data
      assert.ok(page && isDataObject(page) && !Array.isArray(page) && Array.isArray(page.sections))
      expect(page.material).toEqual(material)
      expect(page.links).toEqual([])
      expect(page.linksTruncated).toBe(true)
      expect(page.continuations).toMatchObject({
        links: { tool: "read_record_collection", input: { collection: "material-links", recordId: material.id } }
      })
      expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(researchResultByteLimit)
      collected.push(...page.sections)
      cursor = page.nextCursor
      expect(++pages).toBeLessThanOrEqual(2)
    } while (cursor)

    expect(collected).toEqual(sections)
    expect(data.links).toEqual(links)
    expect(data.sections).toEqual(sections)
  })

  it("keeps organization page metadata but replaces preview cursors with the correct collection tools", async () => {
    const id = "organization:us:one"

    const data = {
      organization: { id, name: "Committee" },
      children: [],
      memberships: { items: [{ id: "member:one" }], nextCursor: "members", warnings: ["Coverage"], truncated: true },
      billActivity: {
        items: [{ bill: { id: "bill:us:119:hr:1", title: "Bill" } }],
        nextCursor: "bills",
        truncated: true
      },
      nextMeeting: null,
      truncated: true
    }

    const getMemberships = vi.fn<NonNullable<LegislationQueryApi["getMemberships"]>>(async () => ({ items: [] }))

    const getCommitteeBillActivity = vi.fn<NonNullable<LegislationQueryApi["getCommitteeBillActivity"]>>(async () => ({
      items: []
    }))

    const api = { ...service(), getOrganization: async () => data, getMemberships, getCommitteeBillActivity }
    const result = await definition(api, "get_organization").execute({ id })
    assert.ok("structuredContent" in result)
    const preview = result.structuredContent.data
    assert.ok(preview && isDataObject(preview) && !Array.isArray(preview))
    expect(preview.memberships).toMatchObject({
      items: data.memberships.items,
      warnings: ["Coverage"],
      truncated: true
    })
    expect(preview.memberships).not.toHaveProperty("nextCursor")
    expect(preview.billActivity).not.toHaveProperty("nextCursor")
    expect(preview.nextMeeting).toBeNull()
    const continuations = preview.continuations
    assert.ok(continuations && isDataObject(continuations) && !Array.isArray(continuations))

    for (const key of ["memberships", "billActivity"]) {
      const handoff = continuations[key]
      assert.ok(handoff && isDataObject(handoff) && !Array.isArray(handoff) && isString(handoff.tool))
      await definition(api, handoff.tool).execute(handoff.input)
    }

    expect(getMemberships).toHaveBeenCalledExactlyOnceWith({ organizationId: id })
    expect(getCommitteeBillActivity).toHaveBeenCalledExactlyOnceWith({ id })
    expect(data.memberships.nextCursor).toBe("members")
    expect(data.billActivity.nextCursor).toBe("bills")
  })
  it("returns a non-retryable failure when a single position cannot fit the consumer budget", async () => {
    const getVote = vi.fn<NonNullable<LegislationQueryApi["getVote"]>>(async () => ({
      vote: { id: "vote:us:one" },
      positions: [{ sourceIdentity: "one" }]
    }))

    const result = await definition({ ...service(), getVote }, "get_vote").execute(
      { id: "vote:us:one" },
      () => researchResultByteLimit + 1
    )

    expect(result).toHaveProperty("isError", true)
    expect(JSON.parse(result.content[0]!.text)).toMatchObject({
      error: "payload_too_large",
      retryable: false,
      message: expect.stringContaining("response envelope exceeds the budget")
    })
    expect(getVote).toHaveBeenCalledOnce()
  })
  it("preserves all roll calls through local position pages and upstream continuation", async () => {
    const positions = Array.from({ length: 300 }, (_, index) => ({
      sourceIdentity: String(index),
      text: "x".repeat(1000)
    }))

    const firstVote = { vote: { id: "vote:us:first" }, positions }
    const emptyVote = { vote: { id: "vote:us:empty" }, positions: [] }
    const lastVote = { vote: { id: "vote:us:last" }, positions: [{ sourceIdentity: "last" }] }

    const api = {
      ...service(),
      getBillVotes: vi.fn<NonNullable<LegislationQueryApi["getBillVotes"]>>(
        async (input: { billId: string; cursor?: string; limit?: number }) => {
          if (input.cursor === "upstream-page") {
            return { items: [lastVote], truncated: false }
          }

          return { items: [firstVote, emptyVote], nextCursor: "upstream-page", truncated: true }
        }
      )
    }

    const tool = definition(api, "get_bill_votes")
    const allPositions: unknown[] = []
    const voteIds = new Set<unknown>()
    let cursor: JsonValue | undefined
    let pageCount = 0

    do {
      const result = await tool.execute({ billId: "bill:us:115:hr:699", limit: 2, cursor })
      assert.ok("structuredContent" in result)
      const data = result.structuredContent.data
      assert.ok(data && isDataObject(data) && !Array.isArray(data) && Array.isArray(data.items))
      expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeLessThanOrEqual(180000)

      for (const item of data.items) {
        assert.ok(item && isDataObject(item) && !Array.isArray(item) && Array.isArray(item.positions))
        assert.ok(item.vote && isDataObject(item.vote) && !Array.isArray(item.vote))
        voteIds.add(item.vote.id)
        allPositions.push(...item.positions)
      }

      cursor = data.nextCursor
      pageCount++
      assert.ok(pageCount < 10)
    } while (cursor)

    expect([...voteIds]).toEqual(["vote:us:first", "vote:us:empty", "vote:us:last"])
    expect(allPositions).toEqual([...positions, ...lastVote.positions])
    expect(api.getBillVotes).toHaveBeenLastCalledWith({
      billId: "bill:us:115:hr:699",
      limit: 2,
      cursor: "upstream-page"
    })
  })
  it("keeps dates wire-safe through repeated schema validation and converts only at execution", async () => {
    const api = service()
    const timestamp = "2025-01-01T00:00:00Z"

    for (const [name, input] of [
      ["search_events", { from: timestamp, to: timestamp }],
      ["search_votes", { from: timestamp }],
      ["search_changes", { observedFrom: timestamp, observedTo: timestamp }]
    ] as const) {
      const tool = definition(api, name)
      const parsed = tool.inputSchema.parse(tool.inputSchema.parse(input))
      expect(parsed).toMatchObject(input)
      expect(await tool.execute(z.json().parse(parsed))).not.toHaveProperty("isError", true)
    }

    expect(api.searchEvents).toHaveBeenCalledWith({ from: new Date(timestamp), to: new Date(timestamp) })
    expect(api.searchVotes).toHaveBeenCalledWith({ from: timestamp })
    expect(api.searchChanges).toHaveBeenCalledWith({
      observedFrom: new Date(timestamp),
      observedTo: new Date(timestamp)
    })
  })
  it("removes nested internal fields before result shaping and budgeting", async () => {
    const api = service()
    vi.mocked(api.getBill).mockResolvedValue({
      bill: {
        id: "bill:us:119:hr:1",
        title: "Education",
        summary: "Omitted summary",
        embedding: [1],
        searchVector: "x".repeat(1_000_000),
        embeddingModel: "internal",
        embeddingInputHash: "internal"
      },
      documents: [{ id: "document:1", text: "Source text", searchVector: "internal" }]
    })
    const result = await definition(api, "get_bill").execute({ id: "bill:us:119:hr:1" })
    expect(result).toHaveProperty("structuredContent", {
      data: {
        bill: { id: "bill:us:119:hr:1", title: "Education" },
        documents: [{ id: "document:1", text: "Source text" }]
      }
    })
    expect(JSON.stringify(result)).not.toContain("internal")
  })
  it("rejects invalid identifiers before executing the query", async () => {
    const api = service()
    expect(await definition(api, "get_bill").execute({ id: "invalid" })).toHaveProperty("isError", true)
    expect(api.getBill).not.toHaveBeenCalled()
  })
  it("binds bounded continuations to the original selection", async () => {
    const api = service()
    vi.mocked(api.searchBills).mockResolvedValue({
      items: Array.from({ length: 20 }, (_, index) => ({ id: `bill:${index}`, text: "x".repeat(25_000) }))
    })
    const tool = definition(api, "search_bills")
    const first = await tool.execute({ query: "education", limit: 20 })
    assert.ok("structuredContent" in first)
    const data = first.structuredContent.data
    assert.ok(data && isDataObject(data) && !Array.isArray(data))
    assert.ok(isString(data.nextCursor))
    expect(Buffer.byteLength(JSON.stringify({ data }))).toBeLessThanOrEqual(180_000)
    expect(await tool.execute({ query: "changed", limit: 20, cursor: data.nextCursor })).toHaveProperty("isError", true)
    expect(api.searchBills).toHaveBeenCalledOnce()
  })
})
