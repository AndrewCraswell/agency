import { createServer, type IncomingHttpHeaders, type IncomingMessage, type OutgoingHttpHeaders } from "node:http"
import { describe, expect, it, onTestFinished } from "vite-plus/test"
import {
  askAgain,
  createAnswerReader,
  createExternalFileLog,
  findSameAnswers,
  type ExternalAnswer
} from "./externalFiles.ts"

const FONT = "https://fonts.example/a.woff2"

const answerWith = (changes: Partial<ExternalAnswer> = {}): ExternalAnswer => ({
  url: FONT,
  request: { "user-agent": "Chrome" },
  hash: "font",
  ...changes
})

describe("createAnswerReader", () => {
  /** A request that got this file, or that Chromium answered from its memory without showing the file. */
  const requestFor = (file: string | null, headers: Record<string, string> = { "user-agent": "Chrome" }) => ({
    url: () => FONT,
    method: () => "GET",
    resourceType: () => "font",
    allHeaders: async () => headers,
    response: async () => ({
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

  const FEWER_HEADERS = { referer: "http://page.test/" }

  /** What a story keeps that gets the font from memory, after others got it with these requests. */
  async function keepAfter(...requests: ReturnType<typeof requestFor>[]) {
    const read = createAnswerReader()

    for (const request of requests) {
      await read(request)
    }

    const log = createExternalFileLog()
    const report = log.addRequest("button")
    const answer = await read(requestFor(null))

    if (answer) {
      report(answer)
    }

    return log.answersTo("button")
  }

  it("keeps every request that can have brought a file from memory", async () => {
    const answers = await keepAfter(requestFor("font"), requestFor("font", FEWER_HEADERS), requestFor("font"))

    expect(Object.values(answers ?? {}).map(({ request }) => request)).toEqual([
      { "user-agent": "Chrome" },
      FEWER_HEADERS
    ])
  })

  it("notices when the host later changes its answer to only one of them", async () => {
    const answers = (await keepAfter(requestFor("font"), requestFor("font", FEWER_HEADERS))) ?? {}
    const names = Object.keys(answers)

    const same = await findSameAnswers(names, answers, async ({ request, hash }) =>
      request.referer === undefined ? hash : "another font"
    )

    expect(names).toHaveLength(2)
    expect(names.filter((name) => same.has(name))).toHaveLength(1)
  })

  it("is uncertain about a file from memory that can be one of two, or that nobody asked for before", async () => {
    expect(await keepAfter(requestFor("font"), requestFor("another font", FEWER_HEADERS))).toBeNull()
    expect(await keepAfter()).toBeNull()
  })
})

describe("createExternalFileLog", () => {
  /** What the log says about a story whose requests got these answers. */
  function answersAfter(...answers: (ExternalAnswer | null)[]) {
    const log = createExternalFileLog()
    answers.forEach((answer) => {
      const report = log.addRequest("button")

      if (answer) {
        report(answer)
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
    report(answerWith())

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

    const same = await findSameAnswers(["font", "picture", "font", "gone", "unknown"], answers, async (answer) => {
      asked.push(answer)

      return { [answers.font.url]: answer.request.accept ? "another font" : "font" }[answer.url] ?? null
    })

    expect(asked).toEqual(Object.values(answers))
    expect([...same]).toEqual(["font"])
  })
})

describe("askAgain", () => {
  /** Starts a host that answers each request with what `answer` returns. */
  async function startHost(
    answer: (request: IncomingMessage) => { headers?: OutgoingHttpHeaders; body?: string; status?: number }
  ) {
    const server = createServer((request, response) => {
      const { headers = {}, body = "", status = 200 } = answer(request)
      response.writeHead(status, headers).end(body)
    })

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve)
    })
    onTestFinished(() => void server.close())

    const address = server.address()

    if (!(address instanceof Object)) {
      throw new Error("Expected a listening TCP server")
    }

    return `http://127.0.0.1:${address.port}/`
  }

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
