import { createReadStream } from "node:fs"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"
import type { z } from "zod"
import { writeFileSafely } from "../adapters/files.ts"
import type { SavedCaptures, CapturesToWrite, CaptureTables } from "../engine/storySelection.ts"
import type { Table } from "../spool.ts"
import { savedCapturesSchema, savedStoryEntry, savedAnswerEntry, savedFileEntry } from "./partSchema.ts"
import { takeLists, type WantedList } from "./takeLists.ts"

const fileIn = (dataDir: string) => path.join(dataDir, "cache", "captures.json")

/** Keeps what the last full run captured, for `--only-changed`. */
export function writeCaptures(dataDir: string, captures: CapturesToWrite): Promise<void> {
  return writeFileSafely(fileIn(dataDir), encodeCaptures(captures))
}

/** Index each entry when it arrives. An unknown field in the local cache can change the decision to skip a story. */
export function captureLists(tables: CaptureTables, insidePart = false): WantedList[] {
  function list<Value>(name: keyof CaptureTables, table: Table<Value>, schema: z.ZodType<[string, Value]>): WantedList {
    return {
      path: insidePart ? ["captures", name] : [name],
      onItem(text) {
        const raw: unknown = JSON.parse(text)
        const entry = schema.parse(raw)

        if (!insidePart && !isDeepStrictEqual(raw, entry)) {
          throw new Error("Unrecognized capture data")
        }

        table.set(...entry)
      }
    }
  }

  return [
    list("stories", tables.stories, savedStoryEntry),
    list("requestedFiles", tables.requestedFiles, savedFileEntry),
    list("externalAnswers", tables.externalAnswers, savedAnswerEntry)
  ]
}

/** A missing, damaged or unfamiliar cache always means a full capture. */
export async function readCaptures(dataDir: string, tables: CaptureTables): Promise<SavedCaptures | null> {
  try {
    const reader = takeLists({ lists: captureLists(tables), mostInItem: 2_000_000, mostLeft: 5_000_000 })

    for await (const chunk of createReadStream(fileIn(dataDir), { encoding: "utf8" })) {
      reader.add(chunk)
    }

    const saved: unknown = JSON.parse(reader.finish())
    const captures = savedCapturesSchema.safeParse(saved).data

    return captures &&
      !captures.stories.length &&
      !captures.requestedFiles.length &&
      !captures.externalAnswers.length &&
      isDeepStrictEqual(captures, saved)
      ? { ...captures, ...tables }
      : null
  } catch {
    return null
  }
}

/** The same list of keyed stories travels inside a part and in the local cache. */
export async function* encodeCaptures(captures: CapturesToWrite | null) {
  if (!captures) {
    yield "null"

    return
  }

  const { stories, requestedFiles, externalAnswers, ...shared } = captures
  let chunk = JSON.stringify(shared).slice(0, -1)
  const lists = { stories, requestedFiles, externalAnswers }

  for (const name of ["requestedFiles", "externalAnswers", "stories"] as const) {
    chunk += ',"' + name + '":['
    let separator = ""

    for (const entry of lists[name].entries()) {
      chunk += separator + JSON.stringify(entry)
      separator = ","

      if (chunk.length >= 65536) {
        yield chunk
        chunk = ""
      }
    }

    chunk += "]"
  }

  yield chunk + "}"
}
