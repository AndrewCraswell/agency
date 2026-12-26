import type { FarmObjects } from "./httpObjects.ts"

const FOLDER = "/objects/"
const BINARY = "application/octet-stream"

/** Answers what `httpObjects` asks. Returns null for a request that isn't about a file. */
export async function answerObject(objects: FarmObjects, request: Request): Promise<Response | null> {
  const { pathname } = new URL(request.url)

  if (!pathname.startsWith(FOLDER)) {
    return null
  }

  const key = pathname.slice(FOLDER.length)

  switch (request.method) {
    case "HEAD": {
      return new Response(null, { status: (await objects.has(key)) ? 200 : 404 })
    }

    case "GET": {
      const length = /^bytes=0-(\d+)$/.exec(request.headers.get("range") ?? "")?.[1]
      const stored = await objects.read(key, length === undefined ? undefined : Number(length) + 1)

      return stored
        ? new Response(Buffer.from(stored.bytes), { headers: { "content-type": BINARY, etag: stored.version } })
        : new Response(null, { status: 404 })
    }

    case "PUT": {
      const contentType = request.headers.get("content-type") ?? BINARY
      const isSaved = await objects.write(key, await request.bytes(), { contentType, isImmutable: true })

      return new Response(null, { status: isSaved ? 204 : 403 })
    }

    default: {
      return new Response(null, { status: 405 })
    }
  }
}
