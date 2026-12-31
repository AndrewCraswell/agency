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
    append(text: string): FileRange {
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
    read(range: FileRange): string {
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
    close() {
      if (handle !== undefined) {
        try {
          closeSync(handle)
        } finally {
          unlinkSync(file)
        }
      }
    }
  }
}
