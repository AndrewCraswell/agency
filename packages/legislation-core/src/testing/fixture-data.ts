import type { JsonFields, JsonValue } from "@repo/legislation-core/input"
import { z } from "zod"

// Fixture mutation tests edit the original graph. Validate each selection without replacing it with a parsed copy.
const json = z.json()
const row = z.record(z.string(), json.optional())
const fixtureRecord = z.custom<JsonFields>((value) => row.safeParse(value).success)
const list = z.custom<JsonValue[]>((value) => z.array(json).safeParse(value).success)
const rows = z.custom<JsonFields[]>((value) => z.array(row).safeParse(value).success)

export const fixtureObject = fixtureRecord.parse.bind(fixtureRecord)
export const fixtureList = list.parse.bind(list)
export const fixtureRows = rows.parse.bind(rows)
