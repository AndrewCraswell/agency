import { limitAsync } from "es-toolkit"
import type { Request, Response } from "playwright"
import { hashBytes } from "../hash.ts"

/** Long enough for a slow host. When the answer takes longer, the story is captured. */
const ANSWER_LIMIT_MS = 5_000
const REQUESTS_AT_ONCE = 16

/**
 * What a page only draws or runs, so that the same file always does the same. A script that loads something itself can
 * read everything about the answer, even how long it took, and nothing can tell whether all of that would be the same.
 */
const COMPARABLE_TYPES = new Set(["font", "image", "script", "stylesheet"])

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

/** What the browser asked for a file with. Asking again with the same gets what the browser would get. */
export type ExternalRequest = Readonly<Partial<Record<(typeof REQUEST_HEADERS)[number], string>>>

/** What another host sent for one way of asking. */
export interface ExternalAnswer {
  url: string
  request: ExternalRequest
  hash: string
}

/**
 * An answer, and all others that it could be. When the browser has a file already, nothing tells which one of its earlier
 * requests brought it.
 */
interface ReceivedAnswer extends ExternalAnswer {
  others?: readonly ExternalAnswer[]
}

/** What is needed of the browser's request. */
interface AnsweredRequest extends Pick<Request, "allHeaders" | "method" | "resourceType" | "url"> {
  response(): Promise<Pick<Response, "body" | "headers" | "status"> | null>
}

/** Every different answer, by a name that stands for the address, the request, and what came back. */
export type ExternalAnswers = Readonly<Record<string, ExternalAnswer>>

/** What Chromium says about a file that it took from its memory. It doesn't show the content then. */
const FROM_MEMORY = "No data found for resource"

async function readBody(response: Pick<Response, "body">): Promise<Uint8Array | "from memory"> {
  try {
    return await response.body()
  } catch (error) {
    if (String(error).includes(FROM_MEMORY)) {
      return "from memory"
    }

    throw error
  }
}

/** All that a page got from one address. Its memory can hold nothing else. */
interface Received {
  /** Every different answer to a request that can be made again, by name. */
  known: Map<string, ExternalAnswer>
  /** Every different file, also from other requests. */
  files: Set<string>
}

const UNKNOWN_FILE = "unknown"

/** Reads what one page gets from other hosts. */
export function createAnswerReader() {
  const received = new Map<string, Received>()

  /** Returns null when there is no file, or when asking for it again could do or get something else. */
  return async (request: AnsweredRequest): Promise<ReceivedAnswer | null> => {
    const response = await request.response().catch(() => null)

    if (response?.status() !== 200 || request.method() !== "GET" || !COMPARABLE_TYPES.has(request.resourceType())) {
      return null
    }

    const url = request.url()
    const { known, files } = received.get(url) ?? { known: new Map<string, ExternalAnswer>(), files: new Set<string>() }
    received.set(url, { known, files })

    try {
      const { asked = [], other = [] } = Object.groupBy(Object.entries(await request.allHeaders()), ([name]) =>
        REQUEST_HEADERS.some((header) => header === name) ? "asked" : "other"
      )

      // The host can choose its answer by a cookie or a key, and those may not be kept.
      if (!other.every(([name]) => UNIMPORTANT_HEADERS.test(name))) {
        files.add(UNKNOWN_FILE)

        return null
      }

      const headers = new Headers(
        Object.entries(response.headers()).filter(([name]) => RESPONSE_HEADERS.includes(name))
      )

      const sent: ExternalRequest = Object.fromEntries(asked)
      const body = await readBody(response)

      if (body !== "from memory") {
        files.add(hashAnswer(body, headers, {}))
      }

      // Browsers always send what they accept. Without it, these are only the headers that Chromium knew before it found
      // the file in its cache. No host ever got such a request, and it can answer with another file.
      if (body === "from memory" || sent.accept === undefined) {
        const [first, ...others] = known.values()

        const isSameFile =
          body === "from memory"
            ? files.size === 1
            : [...known.values()].every(({ request: earlier, hash }) => hash === hashAnswer(body, headers, earlier))

        return first && isSameFile ? { ...first, others } : null
      }

      const answer = { url, request: sent, hash: hashAnswer(body, headers, sent) }
      known.set(nameAnswer(answer), answer)

      return answer
    } catch {
      files.add(UNKNOWN_FILE)

      return null
    }
  }
}

function nameAnswer({ url, request, hash }: ExternalAnswer): string {
  return hashBytes(JSON.stringify([url, request, hash]))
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
  const requests = new Map<string, { answer: ExternalAnswer | null }[]>()

  return {
    /** Notes that a story asks for something. An answer belongs to this request, even if it comes during another story. */
    addRequest(key: string): (answer: ReceivedAnswer) => void {
      type PendingRequest = { answer: ReceivedAnswer | null }

      const request: PendingRequest = { answer: null }
      requests.set(key, [...(requests.get(key) ?? []), request])

      return (answer) => void (request.answer = answer)
    },
    /** Returns a story's answers. Null when a request had none to compare with, or when one address gave two files. */
    answersTo(key: string): ExternalAnswers | null {
      const answers = (requests.get(key) ?? []).map(({ answer }) => answer)
      const received = answers.flatMap((answer) => (answer ? listAnswers(answer) : []))
      const files = new Map(received.map(({ url, hash }) => [url, hash]))

      return answers.every((answer) => answer !== null) && received.every(({ url, hash }) => files.get(url) === hash)
        ? Object.fromEntries(received.map((answer) => [nameAnswer(answer), answer]))
        : null
    }
  }
}

/** The story counts as unchanged only if all of them are still the same. */
function listAnswers({ others = [], ...answer }: ReceivedAnswer): ExternalAnswer[] {
  return [answer, ...others]
}

/** Asks other hosts for these files again, and returns the names of the answers that are still the same. */
export async function findSameAnswers(
  names: readonly string[],
  answers: ExternalAnswers,
  ask: (answer: ExternalAnswer) => Promise<string | null>
): Promise<Set<string>> {
  const askInTurn = limitAsync(ask, REQUESTS_AT_ONCE)

  const same = await Promise.all(
    [...new Set(names)].map(async (name) => {
      const answer = answers[name]

      return answer && (await askInTurn(answer)) === answer.hash ? [name] : []
    })
  )

  return new Set(same.flat())
}

/** Returns the hash that a browser's answer would have. Null when the host doesn't answer with a file in time. */
export async function askAgain({ url, request }: Pick<ExternalAnswer, "url" | "request">): Promise<string | null> {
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
