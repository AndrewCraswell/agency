import * as schema from "@repo/legislation-core/database/schema/schema"
import type { JsonFields } from "@repo/legislation-core/input"
import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, describe, expect, it } from "vite-plus/test"
import { buildMeetingExistenceQuery, buildMeetingParticipantListQuery } from "./meeting-participant-reads"

const pool = new pg.Pool({ connectionString: "postgresql://meeting-participant-read-test.invalid/legislation" })
const database = drizzle(pool, { schema })

afterAll(async () => {
  await pool.end()
})

function cursor(value: JsonFields): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url")
}

describe("meeting participant reads", () => {
  it("checks the parent by ID and excludes soft-deleted meetings", () => {
    const { sql: query, params } = buildMeetingExistenceQuery(database, "meeting:us:1").toSQL()

    expect(params).toEqual(["meeting:us:1", false, 1])
    expect(query).toContain('from "legislation"."legislative_events"')
    expect(query).toContain('"legislative_events"."id" =')
    expect(query).toContain('"legislative_events"."is_deleted" =')
    expect(query).toContain("limit")
  })

  it("binds every filter into the cursor scope and pages by participant name then ID", () => {
    const { sql: query, params } = buildMeetingParticipantListQuery(database, {
      cursor: cursor({
        id: "participant:us:2",
        name: "Baker",
        scope: {
          meetingId: "meeting:us:1",
          organizationId: "organization:us:house",
          personId: "person:us:1",
          role: "witness"
        },
        version: 1
      }),
      meetingId: "meeting:us:1",
      organizationId: "organization:us:house",
      personId: "person:us:1",
      role: "witness"
    }).toSQL()

    expect(params).toEqual([
      "meeting:us:1",
      false,
      "witness",
      "person:us:1",
      "organization:us:house",
      "Baker",
      "Baker",
      "participant:us:2",
      21
    ])
    expect(query).toContain('from "legislation"."event_participants"')
    expect(query).toContain('inner join "legislation"."legislative_events"')
    expect(query).toContain('"event_participants"."event_id" =')
    expect(query).toContain('"event_participants"."role" =')
    expect(query).toContain('"event_participants"."person_id" =')
    expect(query).toContain('"event_participants"."organization_id" =')
    expect(query).toContain('"legislative_events"."is_deleted" =')
    expect(query).toContain('"event_participants"."name" >')
    expect(query).toContain('"event_participants"."id" >')
    expect(query).toContain(
      'order by "legislation"."event_participants"."name" asc, "legislation"."event_participants"."id" asc'
    )
    expect(query).not.toContain(" offset ")
  })

  it("rejects a cursor reused under different filters", () => {
    const mismatched = cursor({
      id: "participant:us:2",
      name: "Baker",
      scope: { meetingId: "meeting:us:1", organizationId: null, personId: null, role: null },
      version: 1
    })

    expect(() =>
      buildMeetingParticipantListQuery(database, {
        cursor: mismatched,
        meetingId: "meeting:us:2"
      })
    ).toThrow("Invalid meeting participant pagination cursor")
  })
})
