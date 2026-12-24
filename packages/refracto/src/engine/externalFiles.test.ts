import { createServer, type IncomingHttpHeaders, type IncomingMessage, type OutgoingHttpHeaders } from "node:http"
import type { AddressInfo } from "node:net"
import { describe, expect, it, onTestFinished } from "vitest"
import {
  askAgain,
  createExternalFileLog,
  findSameFiles,
  type ExternalAnswer,
  type ExternalFiles
} from "./externalFiles.ts"

const FONT = "https://fonts.example/a.woff2"

describe("createExternalFileLog", () => {
  const answer = (hash = "font"): ExternalAnswer => ({ url: FONT, request: { "user-agent": "Chrome" }, hash })

  /** What the log says about a story that made this many requests and got these answers. */
  function filesAfter(requests: number, answers: readonly ExternalAnswer[]) {
    const log = createExternalFileLog()
    Array.from({ length: requests }, () => log.addRequest("button"))
    answers.forEach((received) => log.addAnswer("button", received))

    return log.filesOf("button")
  }

  it("keeps a hash of each file, and what the browser asked for it with", () => {
    const log = createExternalFileLog()
    log.addRequest("button")
    log.addAnswer("button", answer())

    expect(log.filesOf("button")).toEqual({ [FONT]: "font" })
    expect(log.requests()).toEqual({ [FONT]: { "user-agent": "Chrome" } })
    expect(log.filesOf("another")).toEqual({})
  })

  it("accepts the same file twice", () => {
    expect(filesAfter(2, [answer(), answer()])).toEqual({ [FONT]: "font" })
  })

  it("is uncertain when a request had no answer, or when the same address gave two files", () => {
    expect(filesAfter(2, [answer()])).toBeNull()
    expect(filesAfter(2, [answer(), answer("another font")])).toBeNull()
  })
})

describe("findSameFiles", () => {
  it("asks once for each address, and finds the stories whose files are all the same", async () => {
    const [photo, gone] = ["https://photos.example/1.jpg", "https://photos.example/2.jpg"] as const
    const stories: ExternalFiles[] = [{ [FONT]: "font" }, { [FONT]: "font", [photo]: "photo" }, { [gone]: "gone" }, {}]
    const today: Record<string, string> = { [FONT]: "font", [photo]: "another photo" }
    const asked: string[] = []
    const areSame = await findSameFiles(stories, async (url) => {
      asked.push(url)

      return today[url] ?? null
    })

    expect(asked).toEqual([FONT, photo, gone])
    expect(stories.map(areSame)).toEqual([true, false, false, true])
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

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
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
    await askAgain(host, request)

    expect(headers).toMatchObject(request)
  })

  it("notices another file, and headers that decide whether a browser may use it", async () => {
    let answer: { headers: OutgoingHttpHeaders; body: string } = { headers: {}, body: "" }
    const host = await startHost(() => answer)
    const hashOf = (headers: OutgoingHttpHeaders, body = "font") => {
      answer = { headers, body }

      return askAgain(host)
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
      ["http://127.0.0.1:5001", "http://127.0.0.1:5002"].map((origin) => askAgain(host, { origin }))
    )

    expect(first).toEqual(expect.any(String))
    expect(second).toBe(first)
  })

  it("returns nothing for a file that moved or is gone, or a host that doesn't answer", async () => {
    const [moved, gone] = await Promise.all(
      [302, 404].map((status) => startHost(() => ({ status, headers: { location: "/" } })))
    )

    expect(await askAgain(moved!)).toBeNull()
    expect(await askAgain(gone!)).toBeNull()
    // Nothing listens on port 9.
    expect(await askAgain("http://127.0.0.1:9/")).toBeNull()
  })
})
