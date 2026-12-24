import { limitAsync } from "es-toolkit"
import type { Request } from "playwright"
import { hashBytes } from "../hash.ts"

/** Long enough for a slow host. When the answer takes longer, the story is captured. */
const ANSWER_LIMIT_MS = 5_000
const REQUESTS_AT_ONCE = 16

/** What a host can choose its answer by. None of these are secret. */
export const REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "origin",
  "referer",
  "sec-ch-ua",
  "sec-ch-ua-mobile",
  "sec-ch-ua-platform",
  "sec-fetch-dest",
  "sec-fetch-site",
  "user-agent"
] as const

/** What is only about the connection, or about a copy of the file that the browser has already. */
const UNIMPORTANT_HEADERS =
  /^(?::.+|accept-encoding|connection|host|if-modified-since|if-none-match|priority|sec-fetch-.+|upgrade-insecure-requests)$/

/** What decides whether a browser may use the file, and what it takes the file for. */
const RESPONSE_HEADERS = [
  "access-control-allow-credentials",
  "access-control-allow-origin",
  "content-security-policy",
  "content-type",
  "cross-origin-resource-policy",
  "x-content-type-options",
  "x-frame-options"
]

/** A hash of each file that a story loaded from other hosts, by address. */
export type ExternalFiles = Readonly<Record<string, string>>

/** What the browser asked for a file with. Asking again with the same gets what the browser would get. */
export type ExternalRequest = Readonly<Partial<Record<(typeof REQUEST_HEADERS)[number], string>>>

/** A file that another host sent. */
export interface ExternalAnswer {
  url: string
  request: ExternalRequest
  hash: string
}

/** What Chromium says about a file that it took from its memory. It doesn't show the content then. */
const FROM_MEMORY = "No data found for resource"

/** Reads what one page gets from other hosts. */
export function createAnswerReader() {
  /** Every different answer that the page got from an address, by hash. Its memory can hold nothing else. */
  const received = new Map<string, Map<string, ExternalAnswer>>()

  /** Returns null when there is no file, or when asking for it again could do or get something else. */
  return async (request: Request): Promise<ExternalAnswer | null> => {
    const response = await request.response().catch(() => null)

    if (response?.status() !== 200 || request.method() !== "GET") {
      return null
    }

    const url = request.url()
    const known = received.get(url) ?? new Map<string, ExternalAnswer>()
    received.set(url, known)

    try {
      const { asked = [], other = [] } = Object.groupBy(Object.entries(await request.allHeaders()), ([name]) =>
        REQUEST_HEADERS.some((header) => header === name) ? "asked" : "other"
      )

      // The host can choose its answer by a cookie or a key, and those may not be kept.
      if (!other.every(([name]) => UNIMPORTANT_HEADERS.test(name))) {
        return null
      }

      const headers = new Headers(
        Object.entries(response.headers()).filter(([name]) => RESPONSE_HEADERS.includes(name))
      )
      const sent: ExternalRequest = Object.fromEntries(asked)
      const hash = hashAnswer(await response.body(), headers, sent)
      known.set(hash, { url, request: sent, hash })

      return known.get(hash)!
    } catch (error) {
      const [only, another] = known.values()

      return String(error).includes(FROM_MEMORY) && !another ? (only ?? null) : null
    }
  }
}

function hashAnswer(body: Uint8Array, headers: Headers, { origin }: ExternalRequest): string {
  const values = RESPONSE_HEADERS.map((name) => {
    const value = headers.get(name)

    // Some hosts allow the page that asks by its address, which is a new one for each run.
    return value !== null && value === origin ? "the page itself" : value
  })

  return hashBytes(JSON.stringify([hashBytes(body), values]))
}

/** Keeps track of what each story loads from other hosts, where it can change at any time. */
export function createExternalFileLog() {
  const requests = new Map<string, number>()
  const answers = new Map<string, ExternalAnswer[]>()

  return {
    addRequest(key: string) {
      requests.set(key, (requests.get(key) ?? 0) + 1)
    },
    addAnswer(key: string, answer: ExternalAnswer) {
      answers.set(key, [...(answers.get(key) ?? []), answer])
    },
    /** Returns null when a request had no answer to compare with, or when the same address gave two answers. */
    filesOf(key: string): ExternalFiles | null {
      const received = answers.get(key) ?? []
      const files = Object.fromEntries(received.map(({ url, hash }) => [url, hash]))

      return received.length === (requests.get(key) ?? 0) && received.every(({ url, hash }) => files[url] === hash)
        ? files
        : null
    },
    /** What the browser asked for each file with, by address. */
    requests: (): Record<string, ExternalRequest> =>
      Object.fromEntries([...answers.values()].flat().map(({ url, request }) => [url, request]))
  }
}

export type ExternalFileLog = ReturnType<typeof createExternalFileLog>

/** Asks other hosts for these files again, and finds out which stories would still get the same ones. */
export async function findSameFiles(
  files: readonly ExternalFiles[],
  readHash: (url: string) => Promise<string | null>
): Promise<(files: ExternalFiles) => boolean> {
  const urls = [...new Set(files.flatMap((story) => Object.keys(story)))]
  const read = limitAsync(readHash, REQUESTS_AT_ONCE)
  const hashes = new Map(await Promise.all(urls.map(async (url) => [url, await read(url)] as const)))

  return (story) => Object.entries(story).every(([url, hash]) => hashes.get(url) === hash)
}

/** Returns the hash that a browser's answer would have. Null when the host doesn't answer with a file in time. */
export async function askAgain(url: string, request: ExternalRequest = {}): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: request,
      redirect: "manual",
      signal: AbortSignal.timeout(ANSWER_LIMIT_MS)
    })

    return response.status === 200
      ? hashAnswer(new Uint8Array(await response.arrayBuffer()), response.headers, request)
      : null
  } catch {
    return null
  }
}
