import { randomUUID } from "node:crypto"
import { openSync, readSync, writeFileSync, closeSync, unlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

export interface FileRange {
  offset: number
  length: number
}

/** Keep small jobs in a single buffer. Larger ones keep only offsets in memory, even when read out of order. */
export function createSpool() {
  const file = path.join(tmpdir(), `refracto-${randomUUID()}.tmp`)
  const buffer = Buffer.allocUnsafe(256 * 1024)
  let handle: number | undefined
  let offset = 0
  let used = 0

  function flush() {
    handle ??= openSync(file, "wx+", 0o600)
    writeFileSync(handle, buffer.subarray(0, used))
    offset += used
    used = 0
  }

  return {
    append(this: void, text: string): FileRange {
      const bytes = Buffer.from(text)
      const start = offset + used
      let copied = 0

      while (copied < bytes.length) {
        if (used === buffer.length) {
          flush()
        }

        const amount = bytes.copy(buffer, used, copied)
        copied += amount
        used += amount
      }

      return { offset: start, length: bytes.length }
    },
    read(this: void, range: FileRange): string {
      const start = range.offset

      if (start >= offset) {
        return buffer.toString("utf8", start - offset, start - offset + range.length)
      }

      const bytes = Buffer.allocUnsafe(range.length)
      const onDisk = Math.min(range.length, offset - start)
      let received = 0

      while (received < onDisk) {
        const amount = readSync(handle!, bytes, received, onDisk - received, start + received)

        if (!amount) {
          throw new Error("The temporary file ended before the result was complete.")
        }

        received += amount
      }

      buffer.copy(bytes, received, 0, range.length - received)

      return bytes.toString("utf8")
    },
    close,
    [Symbol.dispose]: close,
    table<Value>() {
      return keyedTable<Value>({ append: this.append, read: this.read })
    }
  }

  function close() {
    if (handle !== undefined) {
      try {
        closeSync(handle)
      } finally {
        handle = undefined
        unlinkSync(file)
      }
    }
  }
}

/** A Map and a spillable table can both supply this small interface. Keys stay in memory, values must round-trip through JSON. */
export interface Table<Value> {
  has(this: void, key: string): boolean
  get(this: void, key: string): Value | undefined
  set(this: void, key: string, value: Value): void
  entries(this: void): Iterable<[string, Value]>
  values(this: void): Iterable<Value>
  keys(this: void): Iterable<string>
}

function keyedTable<Value>(file: {
  append(this: void, text: string): FileRange
  read(this: void, range: FileRange): string
}) {
  const index = new Map<string, FileRange>()

  function get(key: string): Value | undefined {
    const range = index.get(key)

    return range && JSON.parse(file.read(range))
  }

  return {
    get,
    has: (key: string) => index.has(key),
    set(key: string, value: Value) {
      index.set(key, file.append(JSON.stringify(value)))
    },
    keys: () => index.keys(),
    *entries(): Generator<[string, Value]> {
      for (const [key, range] of index) {
        yield [key, JSON.parse(file.read(range))]
      }
    },
    *values(): Generator<Value> {
      for (const range of index.values()) {
        yield JSON.parse(file.read(range))
      }
    },
    bytes: (key: string) => index.get(key)!.length
  }
}

export type Spool = ReturnType<typeof createSpool>
