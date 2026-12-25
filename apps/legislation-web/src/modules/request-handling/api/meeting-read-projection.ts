import type { EventLocationPayload, EventVirtualAccessPayload } from "@repo/legislation-core/database/schema/schema"
import { LegislationError } from "@repo/legislation-core/domain/errors"
import { isMember } from "@repo/legislation-core/input"
import type { JsonValue } from "@repo/legislation-core/input"
import { isBoolean, isString } from "es-toolkit"
import type { MeetingRead } from "../../legislation/persistence/queries/meeting-read"
import { projectMeetingSummary } from "./canonical-projection"

export function projectMeetingRead(read: MeetingRead, apiBaseUrl: string) {
  const source = completeSource(read)

  return projectMeetingSummary(
    {
      calendarId: read.calendarId,
      classification: classification(read.classification),
      date: requiredText(read.publisherLocalDate, "meeting publisherLocalDate"),
      description: nullableText(read.description, "meeting description"),
      endsAt: read.endAt,
      id: requiredText(read.id, "meeting ID"),
      isRemote: read.isRemote,
      jurisdictionId: requiredText(read.jurisdictionId, "meeting jurisdictionId"),
      location: location(read.location, read.virtualAccess),
      organizationIds: read.organizationIds,
      sessionIds: read.sessionIds,
      sourceUrl: source.sourceUrl,
      startsAt: read.allDay ? null : read.startAt,
      status: status(read.status),
      title: requiredText(read.name, "meeting title")
    },
    {
      apiBaseUrl,
      sources: [source],
      updatedAt: read.updatedAt
    }
  )
}

function completeSource(read: MeetingRead) {
  if (
    !isText(read.sourceProvider) ||
    !isText(read.sourceUrl) ||
    !read.sourceUrl.startsWith("https://") ||
    read.sourceRetrievedAt === null ||
    !isBoolean(read.sourceIsOfficial)
  ) {
    throw new LegislationError("unprocessable", "meeting canonical provenance is incomplete")
  }

  return {
    isOfficial: read.sourceIsOfficial,
    provider: read.sourceProvider,
    retrievedAt: read.sourceRetrievedAt,
    sourceUpdatedAt: read.sourceUpdatedAt,
    sourceUrl: read.sourceUrl
  }
}

function location(value: EventLocationPayload | null, virtual: EventVirtualAccessPayload | null) {
  if (value === null && virtual === null) {
    return null
  }

  return {
    address: optionalText(value?.address),
    name: optionalText(value?.name),
    room: optionalText(value?.room),
    virtualUrl: optionalText(virtual?.url)
  }
}

function classification(value: string | null): "hearing" | "meeting" | "other" | "session" {
  if (value === "hearing" || value === "meeting" || value === "other" || value === "session") {
    return value
  }

  throw new LegislationError("unprocessable", "meeting classification is not canonical")
}

function status(value: string): "cancelled" | "completed" | "other" | "postponed" | "scheduled" {
  if (isMember(["cancelled", "completed", "other", "postponed", "scheduled"], value)) {
    return value
  }

  throw new LegislationError("unprocessable", "meeting status is not canonical")
}

function requiredText(value: string | null, name: string): string {
  if (!isText(value)) {
    throw new LegislationError("unprocessable", `${name} must be non-empty`)
  }

  return value
}

function nullableText(value: string | null, name: string): string | null {
  return value === null ? null : requiredText(value, name)
}

function optionalText(value: JsonValue | undefined): string | null {
  return isText(value) ? value : null
}

function isText<Input>(value: Input): value is Input & string {
  return isString(value) && value.trim().length > 0
}
