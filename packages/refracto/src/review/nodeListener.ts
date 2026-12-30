import type { IncomingMessage, ServerResponse } from "node:http"
import { pipeline } from "node:stream/promises"
import { MOST_PICTURE_CHARACTERS } from "./schemas.ts"
import { MOST_PICTURES } from "./source.ts"

/** The app sends nothing larger than a comment with all its pictures. The rest is for the words around them. */
const MOST_BYTES = MOST_PICTURES * MOST_PICTURE_CHARACTERS + 1_000_000

/** Answers the app's own requests, and refuses any that another website could have sent. */
export async function answerRequest(
  handle: (request: Request) => Promise<Response>,
  incoming: IncomingMessage,
  outgoing: ServerResponse
): Promise<void> {
  const { method = "GET", headers, url = "/" } = incoming
  const isWrite = method !== "GET" && method !== "HEAD"

  if (!isLocalHost(headers.host) || (isWrite && !isSameSite(headers))) {
    outgoing.writeHead(403).end()

    return
  }

  const body = isWrite ? await readBody(incoming) : undefined

  if (body === null) {
    outgoing.writeHead(413).end()

    return
  }

  const request = new Request(`http://${headers.host}${url}`, { method, body })
  const response = await handle(request)
  outgoing.writeHead(response.status, Object.fromEntries(response.headers))

  if (response.body) {
    // It waits for a slow reader, so a long answer is never in memory as a whole.
    await pipeline(response.body, outgoing)
  } else {
    outgoing.end()
  }
}

/** A website can point its own domain at this computer. Checking the name in the request keeps those out. */
export function isLocalHost(host: string | undefined): boolean {
  return /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host ?? "")
}

/** Browsers send another site's address with its requests, and don't let it send JSON without asking first. */
function isSameSite({ host, origin, "content-type": contentType }: IncomingMessage["headers"]): boolean {
  return (origin === undefined || origin === `http://${host}`) && contentType === "application/json"
}

/** Returns null when the body is larger than anything the app sends. */
async function readBody(incoming: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0

  for await (const chunk of incoming) {
    size += chunk.byteLength

    if (size > MOST_BYTES) {
      return null
    }

    chunks.push(chunk)
  }

  return Buffer.concat(chunks).toString("utf8")
}
