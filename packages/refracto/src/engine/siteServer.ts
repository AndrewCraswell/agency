import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import { isString } from "es-toolkit"
import { contentTypeOf } from "./contentTypes.ts"

/**
 * Every run uses this port, because a story can show its own address. It is below the ones that systems hand out by themselves,
 * so other programs hardly ever have it.
 */
const USUAL_PORT = 26116
export const RESET_PATH = "/__refracto/reset.html"
const RESET_PAGE = Buffer.from("<!doctype html><title>Refracto</title>")

/** Reads a file by its path. Returns null when there is none. */
export type ReadFile = (this: void, file: string) => Promise<Uint8Array | null>

export interface SiteServer {
  url: string
  /** Returns the path of every file of the build that a page has asked for since the last call, even if it isn't there. */
  takeRequestedFiles(this: void): string[]
  close(): Promise<void>
}

/** Reads a file of the build the way the server does. Returns null when there is none, or when it is somewhere else. */
export async function readSiteFile(buildDir: string, file: string): Promise<Uint8Array | null> {
  const root = path.resolve(buildDir)
  const fullPath = path.join(root, toFileName(file))

  return fullPath.startsWith(root + path.sep) ? readFile(fullPath).catch(() => null) : null
}

/**
 * Serves a finished Storybook to capture browsers on this machine. `readSiteFile` reads its files, and `extraFiles` are served from memory by path.
 * If another program has the port, such as a second run at the same time, the server takes any free one.
 *
 * Files are cached for good, because the build doesn't change while the server runs, and a run never opens a page that has files
 * from an earlier one. A browser that keeps files for longer needs another address each time, which is what port 0 is for.
 */
export async function serveSite(
  readSiteFile: ReadFile,
  extraFiles: Readonly<Record<string, Uint8Array>> = {},
  { port = USUAL_PORT }: { port?: number } = {}
): Promise<SiteServer> {
  const files = new Map<string, Promise<Uint8Array | null>>()
  let requested: string[] = []

  function find(pathname: string): Uint8Array | Promise<Uint8Array | null> {
    if (pathname === RESET_PATH) {
      return RESET_PAGE
    }

    const extraFile = extraFiles[pathname]

    if (extraFile) {
      return extraFile
    }

    const file = pathname.slice(1)
    const known = files.get(file)

    if (known) {
      return known
    }

    const reading = readSiteFile(file)
    files.set(file, reading)
    requested.push(file)

    return reading
  }

  const server = createServer(async (request, response) => {
    const pathname = readPathname(request.url)
    const body = pathname ? await find(pathname) : null

    if (!pathname || !body) {
      response.writeHead(404).end()

      return
    }

    response.writeHead(200, {
      "cache-control": "public, max-age=31536000, immutable",
      "content-length": body.byteLength,
      "content-type": contentTypeOf(pathname)
    })
    response.end(request.method === "HEAD" ? undefined : body)
  })

  const listen = (port: number) =>
    new Promise<void>((resolve, reject) => {
      server.once("error", reject)
      server.listen(port, "127.0.0.1", () => {
        server.off("error", reject)
        resolve()
      })
    })

  await listen(port).catch(() => listen(0))

  const address = server.address()

  if (!address || isString(address)) {
    throw new Error("The web server for the Storybook didn't get a port.")
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    takeRequestedFiles() {
      const taken = requested
      requested = []

      return taken
    },
    async close() {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeAllConnections()
      await closed
    }
  }
}

/** The file that a path stands for. A folder stands for its index page. */
export function toFileName(file: string): string {
  return file === "" || file.endsWith("/") ? `${file}index.html` : file
}

/** Reads the path from an address, or from what a browser asks this server for. Returns null if it isn't valid. */
export function readPathname(url: string | undefined): string | null {
  try {
    return decodeURIComponent(new URL(url ?? "/", "http://localhost").pathname)
  } catch {
    return null
  }
}
