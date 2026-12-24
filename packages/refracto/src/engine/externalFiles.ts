import { limitAsync } from "es-toolkit"
import type { Request } from "playwright"
import { hashBytes } from "../hash.ts"

/** Long enough for a slow host. When the answer takes longer, the story is captured. */
const ANSWER_LIMIT_MS = 5_000
const REQUESTS_AT_ONCE = 16

/** A hash of each file that a story loaded from other hosts, by address. */
export type ExternalFiles = Readonly<Record<string, string>>

/** A file that another host sent. */
export interface ExternalAnswer {
  url: string
  /** A host can send another file to another browser, so asking again takes the same name. */
  userAgent: string
  hash: string
}

/** What Chromium says about a file that it took from its memory. It doesn't show the content then. */
const FROM_MEMORY = "No data found for resource"

/** Reads what one page gets from other hosts. */
export function createAnswerReader() {
  /** Every different file that the page got from an address. Its memory can hold nothing else. */
  const received = new Map<string, Set<string>>()

  /** Returns null when there is no file, or when asking for it again could do something else. */
  return async (request: Request): Promise<ExternalAnswer | null> => {
    const response = await request.response().catch(() => null)

    if (response?.status() !== 200 || request.method() !== "GET") {
      return null
    }

    const url = request.url()
    const known = received.get(url) ?? new Set()
    received.set(url, known)
    const hash = await response.body().then(hashBytes, (error: unknown) => {
      const [only, another] = known

      return String(error).includes(FROM_MEMORY) && another === undefined ? only : undefined
    })

    if (hash === undefined) {
      return null
    }

    known.add(hash)

    return { url, hash, userAgent: request.headers()["user-agent"] ?? "" }
  }
}

/** Keeps track of what each story loads from other hosts, where it can change at any time. */
export function createExternalFileLog() {
  const requests = new Map<string, number>()
  const answers = new Map<string, { url: string; hash: string }[]>()
  let userAgent: string | null = null

  return {
    addRequest(key: string) {
      requests.set(key, (requests.get(key) ?? 0) + 1)
    },
    addAnswer(key: string, { url, hash, userAgent: name }: ExternalAnswer) {
      userAgent = name
      answers.set(key, [...(answers.get(key) ?? []), { url, hash }])
    },
    /** Returns null when a request had no answer to compare with, or when the same address gave two answers. */
    filesOf(key: string): ExternalFiles | null {
      const received = answers.get(key) ?? []
      const files = Object.fromEntries(received.map(({ url, hash }) => [url, hash]))

      return received.length === (requests.get(key) ?? 0) && received.every(({ url, hash }) => files[url] === hash)
        ? files
        : null
    },
    userAgent: () => userAgent
  }
}

export type ExternalFileLog = ReturnType<typeof createExternalFileLog>

/** Asks other hosts for these files again, and returns the addresses that still give the same ones. */
export async function findSameFiles(
  files: readonly ExternalFiles[],
  readFile: (url: string) => Promise<Uint8Array | null>
): Promise<(files: ExternalFiles) => boolean> {
  const urls = [...new Set(files.flatMap((story) => Object.keys(story)))]
  const read = limitAsync(readFile, REQUESTS_AT_ONCE)
  const hashes = new Map(
    await Promise.all(
      urls.map(async (url) => {
        const body = await read(url)

        return [url, body && hashBytes(body)] as const
      })
    )
  )

  return (story) => Object.entries(story).every(([url, hash]) => hashes.get(url) === hash)
}

/** Returns null when the host doesn't answer with a file in time. */
export async function readExternalFile(url: string, userAgent: string | null): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url, {
      headers: userAgent === null ? {} : { "user-agent": userAgent },
      redirect: "manual",
      signal: AbortSignal.timeout(ANSWER_LIMIT_MS)
    })

    return response.status === 200 ? new Uint8Array(await response.arrayBuffer()) : null
  } catch {
    return null
  }
}
