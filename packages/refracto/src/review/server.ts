import { readFile } from "node:fs/promises"
import { createServer, type ServerResponse } from "node:http"
import path from "node:path"
import { contentTypeOf } from "../engine/contentTypes.ts"
import { handleReviewRequest } from "./handleRequest.ts"
import { answerRequest, isLocalHost } from "./nodeListener.ts"
import type { StreamedSource } from "./streamedSource.ts"
import { withoutSignIn, type SignInAnswers } from "./withoutSignIn.ts"

export interface ReviewServer {
  url: string
  close(): Promise<void>
}

/** Serves the review app and its data to this computer only. */
export async function serveReview(options: {
  source: StreamedSource
  /** The folder with the built app. */
  appDir: string
  /** The app keeps unfinished reviews in the browser by address, so the port has to stay the same. 0 picks a free one. */
  port: number
  signIn?: SignInAnswers
}): Promise<ReviewServer> {
  const { source, appDir, port, signIn = withoutSignIn } = options

  const readSource = (request: Request) => handleReviewRequest(source, request)

  const server = createServer((request, response) => {
    const pathname = readPathname(request.url)

    if (pathname?.startsWith("/api/")) {
      void answerRequest(readSource, request, response).catch(() => response.destroy())
    } else if (pathname?.startsWith("/auth/")) {
      void answerRequest(signIn, request, response).catch(() => response.destroy())
    } else if (pathname && isLocalHost(request.headers.host)) {
      void sendAppFile(appDir, pathname, response)
    } else {
      response.writeHead(400).end()
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      reject(
        error.code === "EADDRINUSE"
          ? new Error(`Port ${port} is in use. If Refracto isn’t already open, choose another port with --port.`)
          : error
      )
    })
    server.listen(port, "127.0.0.1", resolve)
  })

  const address = server.address()

  return {
    url: `http://localhost:${address instanceof Object && address ? address.port : port}`,
    async close() {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeAllConnections()
      await closed
    }
  }
}

/** Sends a file, or the app's page for an address that the app handles itself. */
async function sendAppFile(appDir: string, pathname: string, response: ServerResponse): Promise<void> {
  const root = path.resolve(appDir)
  const file = path.join(root, pathname)
  const asset = file.startsWith(root + path.sep) ? await readFile(file).catch(() => null) : null

  const body =
    asset ?? (path.extname(pathname) ? null : await readFile(path.join(root, "index.html")).catch(() => null))

  if (!body) {
    response.writeHead(404).end()

    return
  }

  response.writeHead(200, {
    // Vite puts a hash in the name of everything under assets.
    "cache-control": asset && pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
    "content-type": contentTypeOf(asset ? pathname : ".html"),
    "x-content-type-options": "nosniff"
  })
  response.end(body)
}

function readPathname(url: string | undefined): string | null {
  try {
    return decodeURIComponent(new URL(url ?? "/", "http://localhost").pathname)
  } catch {
    return null
  }
}
