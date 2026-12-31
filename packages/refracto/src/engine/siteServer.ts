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
  /**
   * Serves another Storybook from now on. `readFile` also reads those of its files that aren't in `files`, because hardly any
   * page asks for them. Returns false if a browser can still have a file that the new one has with other
   * content, or that is no longer there although the new one asks for it. Such a browser must not be used again.
   */
  replaceFiles(this: void, files: ReadonlyMap<string, Uint8Array>, readFile: ReadFile): Promise<boolean>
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
  { isReplacedLater = false, port = USUAL_PORT }: { isReplacedLater?: boolean; port?: number } = {}
): Promise<SiteServer> {
  let readFile = readSiteFile
  let isFinal = !isReplacedLater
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

    const reading = readFile(file)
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
      "cache-control": isFinal || isNamedByContent(pathname) ? "public, max-age=31536000, immutable" : "no-store",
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
    async replaceFiles(newFiles, readNewFile) {
      const kept = [...files.keys()].filter((file) => isNamedByContent(`/${file}`))
      const bytes = new Map(await Promise.all(kept.map(async (file) => [file, await files.get(file)!] as const)))
      readFile = readNewFile
      isFinal = true
      files.clear()
      // The browser won't ask for these again, so nobody would know that the new Storybook uses them.
      requested = kept.filter((file) => newFiles.has(file))

      return areSafeToKeep(bytes, newFiles)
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

/** Vite and webpack put a hash of the content in the names of a build's own files. */
function isNamedByContent(pathname: string): boolean {
  return /[-.][\w-]{8,}\.\w+$/.test(pathname)
}

/**
 * A browser may keep a file if the new Storybook has the same one, or has none and never asks for it. That is only sure for
 * code with a hash in its name, because the name has to be written out where it is used. A Storybook can put any other name
 * together while it runs, such as `product-${kind}.png`.
 */
function areSafeToKeep(
  kept: ReadonlyMap<string, Uint8Array | null>,
  newFiles: ReadonlyMap<string, Uint8Array>
): boolean {
  const gone = new Set<string>()

  for (const [file, bytes] of kept) {
    const newBytes = newFiles.get(file)

    if (!newBytes) {
      const nameEnd = readNameEnd(file, file.lastIndexOf("."))

      if (!/\.(?:css|js|mjs)$/.test(file) || !/[\dA-Z_]/.test(nameEnd)) {
        return false
      }

      gone.add(nameEnd)
    } else if (!bytes || Buffer.compare(bytes, newBytes) !== 0) {
      return false
    }
  }

  return gone.size === 0 || ![...newFiles].some(([file, bytes]) => mentionsAny(file, bytes, gone))
}

/** Looks at what comes before each dot, because searching for hundreds of names one by one takes too long. */
function mentionsAny(file: string, bytes: Uint8Array, nameEnds: ReadonlySet<string>): boolean {
  if (!/\.(?:css|html|js|json|mjs)$/.test(file)) {
    return false
  }

  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1")

  for (let dot = text.indexOf("."); dot !== -1; dot = text.indexOf(".", dot + 1)) {
    if (nameEnds.has(readNameEnd(text, dot))) {
      return true
    }
  }

  return false
}

/** The part of a name that comes from the file's content is right before its last dot. */
const readNameEnd = (text: string, dot: number) => text.slice(Math.max(0, dot - 8), dot)

/** Reads the path from an address, or from what a browser asks this server for. Returns null if it isn't valid. */
export function readPathname(url: string | undefined): string | null {
  try {
    return decodeURIComponent(new URL(url ?? "/", "http://localhost").pathname)
  } catch {
    return null
  }
}
