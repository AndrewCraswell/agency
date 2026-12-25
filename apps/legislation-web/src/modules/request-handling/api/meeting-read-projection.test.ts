import { describe, expect, it } from "vite-plus/test"
import type { MeetingRead } from "../../legislation/persistence/queries/meeting-read"
import { projectMeetingRead } from "./meeting-read-projection"

function meeting(calendarId: string | null): MeetingRead {
  return {
    allDay: false,
    calendarId,
    classification: "meeting",
    description: null,
    endAt: null,
    id: "event:wa:rules-1",
    isRemote: false,
    jurisdictionId: "jurisdiction:wa",
    location: null,
    name: "Rules Committee",
    organizationIds: ["organization:wa:house"],
    publisherLocalDate: "2026-08-17",
    sessionIds: ["session:wa:2026"],
    sourceIsOfficial: true,
    sourceProvider: "wa-legislature",
    sourceRetrievedAt: new Date("2026-08-01T00:00:00.000Z"),
    sourceSequence: 1,
    sourceUpdatedAt: null,
    sourceUrl: "https://leg.wa.gov/events/rules-1",
    startAt: new Date("2026-08-17T17:00:00.000Z"),
    status: "scheduled",
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    virtualAccess: null
  }
}

describe("meeting read projection", () => {
  it("does not invent a clock time or remote status for a date-only hearing", () => {
    expect(
      projectMeetingRead({ ...meeting(null), allDay: true, isRemote: null }, "https://api.example.test")
    ).toMatchObject({
      startsAt: null,
      isRemote: null,
      date: "2026-08-17"
    })
  })
  it("projects the persisted singular calendar relation, including no calendar", () => {
    const baseUrl = "https://api.example.test"
    expect(projectMeetingRead(meeting(null), baseUrl)).toMatchObject({ calendarId: null, type: "meeting" })
    expect(projectMeetingRead(meeting("calendar:wa:committee-schedule"), baseUrl)).toMatchObject({
      calendarId: "calendar:wa:committee-schedule",
      type: "meeting"
    })
  })
})
