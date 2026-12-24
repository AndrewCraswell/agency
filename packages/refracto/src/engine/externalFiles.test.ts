import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { describe, expect, it, onTestFinished } from "vitest"
import { hashBytes } from "../hash.ts"
import {
  createExternalFileLog,
  findSameFiles,
  readExternalFile,
  type ExternalAnswer,
  type ExternalFiles
} from "./externalFiles.ts"

const FONT = "https://fonts.example/a.woff2"
const bytes = (text: string) => new TextEncoder().encode(text)

describe("createExternalFileLog", () => {
  const answer = (hash = "font"): ExternalAnswer => ({ url: FONT, userAgent: "Chrome", hash })

  /** What the log says about a story that made this many requests and got these answers. */
  function filesAfter(requests: number, answers: readonly ExternalAnswer[]) {
    const log = createExternalFileLog()
    Array.from({ length: requests }, () => log.addRequest("button"))
    answers.forEach((received) => log.addAnswer("button", received))

    return log.filesOf("button")
  }

  it("keeps a hash of each file, and the browser's name", () => {
    const log = createExternalFileLog()
    log.addRequest("button")
    log.addAnswer("button", answer())

    expect(log.filesOf("button")).toEqual({ [FONT]: "font" })
    expect(log.userAgent()).toBe("Chrome")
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
    const font = { [FONT]: hashBytes("font") }
    const stories: ExternalFiles[] = [font, { ...font, [photo]: hashBytes("photo") }, { [gone]: hashBytes("gone") }, {}]
    const today: Record<string, string> = { [FONT]: "font", [photo]: "another photo" }
    const asked: string[] = []
    const areSame = await findSameFiles(stories, async (url) => {
      asked.push(url)

      return url in today ? bytes(today[url]!) : null
    })

    expect(asked).toEqual([FONT, photo, gone])
    expect(stories.map(areSame)).toEqual([true, false, false, true])
  })
})

describe("readExternalFile", () => {
  async function startHost() {
    const server = createServer((request, response) => {
      const status = { "/name": 200, "/moved": 302 }[request.url ?? ""] ?? 404
      response.writeHead(status, { location: "/name" })
      response.end(status === 200 ? request.headers["user-agent"] : "")
    })
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve)
    })
    onTestFinished(() => void server.close())

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  }

  it("asks in the browser's name", async () => {
    expect(await readExternalFile(`${await startHost()}/name`, "Chrome")).toEqual(bytes("Chrome"))
  })

  it("returns nothing for a file that moved or is gone, or a host that doesn't answer", async () => {
    const host = await startHost()

    expect(await readExternalFile(`${host}/moved`, null)).toBeNull()
    expect(await readExternalFile(`${host}/gone`, null)).toBeNull()
    // Nothing listens on port 9.
    expect(await readExternalFile("http://127.0.0.1:9/", null)).toBeNull()
  })
})
