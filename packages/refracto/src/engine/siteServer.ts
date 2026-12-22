import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"

const CONTENT_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp4": "video/mp4",
  ".otf": "font/otf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
}

export interface SiteServer {
  url: string
  close(): Promise<void>
}

/**
 * Serves a finished Storybook to capture browsers on this machine. `extraFiles` are served from memory by path.
 * Files are cached for good, because the build doesn't change while the server runs and each server has its own port.
 */
export async function serveSite(
  buildDir: string,
  extraFiles: Readonly<Record<string, Uint8Array>> = {}
): Promise<SiteServer> {
  const root = path.resolve(buildDir)
  const files = new Map<string, Promise<Uint8Array | null>>()

  function load(pathname: string): Promise<Uint8Array | null> {
    const file = path.join(root, pathname.endsWith("/") ? `${pathname}index.html` : pathname)

    if (!file.startsWith(root + path.sep)) {
      return Promise.resolve(null)
    }

    return readFile(file).catch(() => null)
  }

  function find(pathname: string): Promise<Uint8Array | null> {
    const known = files.get(pathname) ?? load(pathname)
    files.set(pathname, known)

    return known
  }

  for (const [pathname, bytes] of Object.entries(extraFiles)) {
    files.set(pathname, Promise.resolve(bytes))
  }

  const server = createServer(async (request, response) => {
    const pathname = readPathname(request.url)
    const body = pathname ? await find(pathname) : null

    if (!pathname || !body) {
      response.writeHead(404).end()
      return
    }

    const extension = path.extname(pathname) || ".html"
    response.writeHead(200, {
      "cache-control": "public, max-age=31536000, immutable",
      "content-length": body.byteLength,
      "content-type": CONTENT_TYPES[extension] ?? "application/octet-stream"
    })
    response.end(request.method === "HEAD" ? undefined : body)
  })

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", resolve)
  })

  const address = server.address()

  if (!address || typeof address === "string") {
    throw new Error("The web server for the Storybook didn't get a port.")
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    async close() {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeAllConnections()
      await closed
    }
  }
}

function readPathname(url: string | undefined): string | null {
  try {
    return decodeURIComponent(new URL(url ?? "/", "http://localhost").pathname)
  } catch {
    return null
  }
}
