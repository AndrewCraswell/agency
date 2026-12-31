import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http"
import { describe, expect, it } from "vite-plus/test"
import { startHost } from "../fixtures/startHost.ts"
import {
  askAgain,
  createAnswerReader,
  createExternalFileLog,
  findSameAnswers,
  type ExternalAnswer,
  type ExternalAnswers
} from "./externalFiles.ts"

const FONT = "https://fonts.example/a.woff2"

const answerWith = (changes: Partial<ExternalAnswer> = {}): ExternalAnswer => ({
  url: FONT,
  request: { "user-agent": "Chrome" },
  hash: "font",
  ...changes
})

describe("createAnswerReader", () => {
  const FOR_TEXT = new Set(["font"])
  const COMPLETE = { accept: "*/*", "user-agent": "Chrome" }
  const WITH_ORIGIN = { accept: "*/*", origin: "http://page.test" }
  /** All that Chromium says about a request for a file that it has in its cache. */
  const FROM_CACHE = { referer: "http://page.test/" }

  /** A request that got this file, or that Chromium answered from its memory without showing the file. */
  const requestFor = (file: string | null, headers: Record<string, string> = COMPLETE, fromServiceWorker = false) => ({
    url: () => FONT,
    method: () => "GET",
    allHeaders: async () => headers,
    response: async () => ({
      fromServiceWorker: () => fromServiceWorker,
      status: () => 200,
      headers: () => ({}),
      async body() {
        if (file === null) {
          throw new Error("Protocol error (Network.getResponseBody): No data found for resource with given identifier")
        }

        return Buffer.from(file)
      }
    })
  })

  type MadeUpRequest = ReturnType<typeof requestFor>

  /** What a story keeps for its request, after other stories made theirs. */
  async function keepAfter(others: readonly MadeUpRequest[], own: MadeUpRequest, types = FOR_TEXT) {
    const read = createAnswerReader()

    for (const request of others) {
      await read(request, FOR_TEXT)
    }

    const log = createExternalFileLog()
    const report = log.addRequest("button")
    const answers = await read(own, types)

    if (answers) {
      report(answers)
    }

    return log.answersTo("button")
  }

  const listRequests = (answers: ExternalAnswers | null) => Object.values(answers ?? {}).map(({ request }) => request)

  it("keeps every request that can have brought a file from memory", async () => {
    const others = [requestFor("font"), requestFor("font", WITH_ORIGIN), requestFor("font")]

    expect(listRequests(await keepAfter(others, requestFor(null)))).toEqual([COMPLETE, WITH_ORIGIN])
  })

  it("notices when the host later changes its answer to only one of them", async () => {
    const answers = (await keepAfter([requestFor("font"), requestFor("font", WITH_ORIGIN)], requestFor(null))) ?? {}
    const names = Object.keys(answers)

    const same = await findSameAnswers(names, new Map(Object.entries(answers)), async ({ request, hash }) =>
      request.origin === undefined ? hash : "another font"
    )

    expect(names).toHaveLength(2)
    expect(names.filter((name) => same.has(name))).toHaveLength(1)
  })

  it("keeps the request that brought a file from the cache, and not the few headers that Chromium reports for it", async () => {
    expect(listRequests(await keepAfter([requestFor("font")], requestFor("font", FROM_CACHE)))).toEqual([COMPLETE])
  })

  it.each([
    ["can be one of two", [requestFor("font"), requestFor("another font", WITH_ORIGIN)]],
    ["nobody asked for before", []],
    ["was only seen in the cache before", [requestFor("font", FROM_CACHE)]]
  ])("is uncertain about a file that %s", async (_name, others) => {
    expect(await keepAfter(others, requestFor(null))).toBeNull()
    expect(await keepAfter(others, requestFor("font", FROM_CACHE))).toBeNull()
  })

  it.each([
    ["without what it accepts", FROM_CACHE],
    ["with a cookie", { ...COMPLETE, cookie: "member=yes" }]
  ])("is uncertain after a request %s brought another file", async (_name, headers) => {
    const another = requestFor("another font", headers)

    expect(await keepAfter([requestFor("font")], another)).toBeNull()
    // The browser doesn't show which of the two it has in its memory.
    expect(await keepAfter([requestFor("font"), another], requestFor(null))).toBeNull()
  })

  it("keeps the request that brought a file, even if the answer from the cache was read first", async () => {
    const others = [requestFor("font", FROM_CACHE), requestFor("font")]

    expect(listRequests(await keepAfter(others, requestFor(null)))).toEqual([COMPLETE])
  })

  it("keeps nothing for a request that a service worker answered, because the worker's own requests count", async () => {
    expect(await keepAfter([], requestFor("font", FROM_CACHE, true))).toEqual({})
  })

  it("is uncertain about a file that a script reads, too", async () => {
    expect(await keepAfter([], requestFor("font"), new Set(["font", "fetch"]))).toBeNull()
  })
})

describe("createExternalFileLog", () => {
  /** What the log says about a story whose requests got these answers. */
  function answersAfter(...answers: (ExternalAnswer | null)[]) {
    const log = createExternalFileLog()
    answers.forEach((answer) => {
      const report = log.addRequest("button")

      if (answer) {
        report([answer])
      }
    })

    const answered = log.answersTo("button")

    return answered ? Object.values(answered) : undefined
  }

  it("keeps each different answer once", () => {
    const image = answerWith({ request: { accept: "image/webp" } })

    expect(answersAfter(answerWith(), answerWith(), image)).toEqual([answerWith(), image])
    expect(answersAfter()).toEqual([])
  })

  it("is uncertain when a request had no answer, or when the same address gave two files", () => {
    expect(answersAfter(answerWith(), null)).toBeUndefined()
    expect(answersAfter(answerWith(), answerWith({ hash: "another font" }))).toBeUndefined()
  })

  it("gives an answer to the story that asked, even when the next one has started", () => {
    const log = createExternalFileLog()
    const report = log.addRequest("button")
    log.addRequest("card")
    report([answerWith()])

    expect(Object.values(log.answersTo("button") ?? {})).toEqual([answerWith()])
    expect(log.answersTo("card")).toBeNull()
  })
})

describe("findSameAnswers", () => {
  it("asks once in each way that a story did, and finds the answers that are still the same", async () => {
    const answers = {
      font: answerWith(),
      picture: answerWith({ request: { accept: "image/webp" } }),
      gone: answerWith({ url: "https://photos.example/1.jpg" })
    }

    const asked: ExternalAnswer[] = []

    const same = await findSameAnswers(
      ["font", "picture", "font", "gone", "unknown"],
      new Map(Object.entries(answers)),
      async (answer) => {
        asked.push(answer)

        return { [answers.font.url]: answer.request.accept ? "another font" : "font" }[answer.url] ?? null
      }
    )

    expect(asked).toEqual(Object.values(answers))
    expect([...same]).toEqual(["font"])
  })
})

describe("askAgain", () => {
  it("asks with what the browser asked with", async () => {
    const request = {
      accept: "image/webp",
      origin: "http://page.test",
      referer: "http://page.test/",
      "user-agent": "Chrome"
    }

    let headers: IncomingHttpHeaders = {}

    const host = await startHost((received) => {
      headers = received.headers

      return {}
    })

    await askAgain({ url: host, request })

    expect(headers).toMatchObject(request)
  })

  it("notices another file, and headers that decide whether a browser may use it", async () => {
    type TestAnswer = { headers: OutgoingHttpHeaders; body: string }

    let answer: TestAnswer = { headers: {}, body: "" }
    const host = await startHost(() => answer)

    const hashOf = (headers: OutgoingHttpHeaders, body = "font") => {
      answer = { headers, body }

      return askAgain({ url: host, request: {} })
    }

    const allowed = { "access-control-allow-origin": "*", "content-type": "font/ttf" }
    const hash = await hashOf(allowed)

    expect(await hashOf({ ...allowed, date: "Fri, 02 Jan 2026 00:00:00 GMT", etag: "2" })).toBe(hash)
    expect(await hashOf(allowed, "another font")).not.toBe(hash)
    expect(await hashOf({ "content-type": "font/ttf" })).not.toBe(hash)
    expect(await hashOf({ ...allowed, "content-type": "text/html" })).not.toBe(hash)
  })

  it("accepts a host that allows whichever page asks", async () => {
    const host = await startHost(({ headers }) => ({ headers: { "access-control-allow-origin": headers.origin } }))

    const [first, second] = await Promise.all(
      ["http://127.0.0.1:5001", "http://127.0.0.1:5002"].map((origin) => askAgain({ url: host, request: { origin } }))
    )

    expect(first).toEqual(expect.any(String))
    expect(second).toBe(first)
  })

  it("returns nothing for a file that moved or is gone, or a host that doesn't answer", async () => {
    const [moved, gone] = await Promise.all(
      [302, 404].map((status) => startHost(() => ({ status, headers: { location: "/" } })))
    )

    expect(await askAgain({ url: moved!, request: {} })).toBeNull()
    expect(await askAgain({ url: gone!, request: {} })).toBeNull()
    // Nothing listens on port 9.
    expect(await askAgain({ url: "http://127.0.0.1:9/", request: {} })).toBeNull()
  })
})
