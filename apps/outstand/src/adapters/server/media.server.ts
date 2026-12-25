import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { uploads, uploadChunks, mediaAccess } from "../../db/schema.ts"
import { imageLimit, videoLimit, mediaError, mediaTypes } from "../../domain/media.ts"
import { prepared } from "./prepared.server.ts"

const chunkSize = 1_000_000

// Replaying an upload must reuse the same blob without sharing it across clients.
async function storageKey(bytes: Uint8Array<ArrayBuffer>, organizationId: string, workspaceId: string) {
  const content = await crypto.subtle.digest("SHA-256", bytes)
  const scope = JSON.stringify([organizationId, workspaceId, Array.from(new Uint8Array(content))])
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(scope))

  return Array.from(new Uint8Array(digest, 0, 18), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function matches(bytes: Uint8Array, mime: string) {
  if (bytes.length < 12) {
    return false
  }

  const magic = String.fromCharCode(...bytes.subarray(0, 12))

  switch (mime) {
    case "image/png":
      return magic.startsWith("\x89PNG\r\n\x1a\n")
    case "image/jpeg":
      return magic.startsWith("\xff\xd8\xff")
    case "image/webp":
      return magic.startsWith("RIFF") && magic.endsWith("WEBP")
    case "video/mp4":
      return (
        bytes.length >= 24 &&
        magic.slice(4, 8) === "ftyp" &&
        /^(isom|iso[2-9]|mp4[12]|avc1|dash|M4V )$/.test(magic.slice(8))
      )
    case "video/webm":
      return magic.startsWith("\x1a\x45\xdf\xa3") && new TextDecoder().decode(bytes.subarray(0, 256)).includes("webm")
    default:
      return false
  }
}

function rangeOf(value: string | null, size: number) {
  if (!value) {
    return { start: 0, end: size - 1 }
  }

  const parts = /^bytes=(\d*)-(\d*)$/.exec(value)

  if (!parts || (!parts[1] && !parts[2])) {
    return
  }

  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]))
  const end = parts[1] && parts[2] ? Math.min(size - 1, Number(parts[2])) : size - 1

  if (start <= end) {
    return { start, end }
  }
}

async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader()

  if (!reader) {
    return new Uint8Array()
  }

  const parts: Uint8Array[] = []
  let size = 0

  while (true) {
    const chunk = await reader.read()

    if (chunk.done) {
      break
    }

    size += chunk.value.byteLength

    if (size > limit) {
      await reader.cancel()

      return
    }

    parts.push(chunk.value)
  }

  const result = new Uint8Array(size)
  let offset = 0

  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }

  return result
}

function streamClip(db: D1Database, organizationId: string, id: string, start: number, end: number) {
  let index = Math.floor(start / chunkSize)

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await drizzle(db)
        .select({ content: uploadChunks.content })
        .from(uploadChunks)
        .where(
          and(
            eq(uploadChunks.organizationId, organizationId),
            eq(uploadChunks.id, id),
            eq(uploadChunks.sequence, index)
          )
        )
        .get()

      const chunk = part?.content

      if (!chunk) {
        controller.error(new Error("Missing video segment."))

        return
      }

      const offset = index * chunkSize
      controller.enqueue(new Uint8Array(chunk).subarray(Math.max(0, start - offset), end - offset + 1))
      index++

      if (index * chunkSize > end) {
        controller.close()
      }
    }
  })
}

export async function media(
  request: Request,
  db: D1Database,
  organizationId: string,
  headers: Headers,
  workspaceId: string
) {
  const orm = drizzle(db)
  const url = new URL(request.url)
  const error = (message: string, status: number) => Response.json({ error: message }, { status })

  if (url.pathname === "/api/media" && request.method === "POST") {
    const mime = request.headers.get("Content-Type") || ""
    const extension = mediaTypes.get(mime)

    if (!extension) {
      return error(mediaError(mime, 0, "storage"), 415)
    }

    const video = mime.startsWith("video/")
    const limit = video ? videoLimit : imageLimit
    const length = Number(request.headers.get("Content-Length"))

    if (length > limit) {
      return error(mediaError(mime, length, "storage"), 413)
    }

    const bytes = await readBody(request, limit)

    if (!bytes) {
      return error(mediaError(mime, limit + 1, "storage"), 413)
    }

    if (!matches(bytes, mime)) {
      return error("The file does not match its format.", 415)
    }

    const id = (await storageKey(bytes, organizationId, workspaceId)) + "." + extension

    const statements = [
      prepared(
        db,
        orm
          .insert(uploads)
          .values({ organizationId, id, mime, content: video ? sql`zeroblob(0)` : bytes.buffer })
          .onConflictDoNothing()
      ),
      prepared(db, orm.insert(mediaAccess).values({ organizationId, id, workspaceId }).onConflictDoNothing())
    ]

    if (video) {
      for (let i = 0; i * chunkSize < bytes.length; i++) {
        const part = bytes.slice(i * chunkSize, (i + 1) * chunkSize)
        statements.push(
          prepared(
            db,
            orm
              .insert(uploadChunks)
              .values({ organizationId, id, sequence: i, content: part.buffer })
              .onConflictDoNothing()
          )
        )
      }
    }

    await db.batch(statements)

    return Response.json({ src: "/api/media/" + id }, { headers })
  }

  if (url.pathname.startsWith("/api/media/") && request.method === "GET") {
    const id = url.pathname.slice(11)

    const result = await orm
      .select({ content: uploads.content, mime: uploads.mime })
      .from(uploads)
      .where(and(eq(uploads.organizationId, organizationId), eq(uploads.id, id)))
      .get()

    if (!result) {
      return error("File unavailable", 404)
    }

    headers.set("Content-Type", result.mime)
    headers.set("X-Content-Type-Options", "nosniff")
    headers.set("Cache-Control", "private, no-store")

    if (!result.mime.startsWith("video/")) {
      return new Response(new Uint8Array(result.content), { headers })
    }

    const total = await orm
      .select({ size: sql<number | null>`sum(length(${uploadChunks.content}))` })
      .from(uploadChunks)
      .where(and(eq(uploadChunks.organizationId, organizationId), eq(uploadChunks.id, id)))
      .get()

    const size = total?.size

    if (!size) {
      return error("Video unavailable", 404)
    }

    const requested = request.headers.get("Range")
    const range = rangeOf(requested, size)
    headers.set("Accept-Ranges", "bytes")

    if (!range) {
      headers.set("Content-Range", "bytes */" + size)

      return new Response(null, { status: 416, headers })
    }

    const { start, end } = range

    if (requested) {
      headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size)
    }

    headers.set("Content-Length", String(end - start + 1))

    return new Response(streamClip(db, organizationId, id, start, end), { status: requested ? 206 : 200, headers })
  }

  return error("Invalid media request", 405)
}
