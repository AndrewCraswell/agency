import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { S3Client } from "@aws-sdk/client-s3"
import { beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test"
import { copyIntoProject } from "./copyIntoProject.ts"

const BUCKET = "/refracto/"
const OLD = "projects/-better-apps-refracto/runs/"
const NEW = "betterapps/refracto/runs/"
const MOST_LISTED = 2

/** Each file has a later time than the ones that were saved before it. */
let files: Map<string, { text: string; savedAt: number }>
let savedCount: number
let log: string[]
let client: S3Client

/** What happens after the bucket has read a file for a copy, and before the copy is there. It can refuse the copy. */
const duringCopy = vi.fn<(key: string) => "refused" | void>()

function save(key: string, text: string) {
  savedCount += 1
  files.set(key, { text, savedAt: savedCount * 1000 })
}

const read = (key: string) => files.get(key)?.text
const versionOf = (text: string) => `"${createHash("md5").update(text).digest("hex")}"`

const describeVersion = ({ text, savedAt }: { text: string; savedAt: number }) =>
  `<ETag>${versionOf(text)}</ETag><LastModified>${new Date(savedAt).toISOString()}</LastModified>`

/** Stands in for R2's S3 address, with R2's own conditions for where a copy goes. It lists two files at a time. */
async function startBucket() {
  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "", "http://localhost")
    const source = request.headersDistinct["x-amz-copy-source"]?.[0]

    const answer = (status: number, body: string) =>
      response.writeHead(status, { "content-type": "application/xml" }).end(body)

    if (source === undefined) {
      const prefix = searchParams.get("prefix") ?? ""
      const after = searchParams.get("continuation-token") ?? ""

      const matching = [...files]
        .filter(([key]) => key.startsWith(prefix) && key > after)
        .toSorted(([one], [other]) => (one < other ? -1 : 1))

      const listed = matching.slice(0, MOST_LISTED)
      const next = listed.length < matching.length ? listed.at(-1)![0] : ""

      const contents = listed.map(
        ([key, file]) =>
          `<Contents><Key>${key}</Key>${describeVersion(file)}<Size>${file.text.length}</Size></Contents>`
      )

      return answer(
        200,
        `<ListBucketResult>${next && `<NextContinuationToken>${next}</NextContinuationToken>`}${contents.join("")}</ListBucketResult>`
      )
    }

    const to = decodeURIComponent(pathname.slice(BUCKET.length))
    const text = read(decodeURIComponent(source.slice(BUCKET.length - 1)))!

    if (duringCopy(to) === "refused") {
      return answer(403, "<Error><Code>AccessDenied</Code><Message>AccessDenied</Message></Error>")
    }

    const current = read(to)
    const expected = request.headers["cf-copy-destination-if-match"]
    const isAllowed = current === undefined ? expected === undefined : expected === versionOf(current)

    if (!isAllowed || (expected === undefined && request.headers["cf-copy-destination-if-none-match"] !== "*")) {
      return answer(412, "<Error><Code>PreconditionFailed</Code></Error>")
    }

    save(to, text)

    return answer(200, `<CopyObjectResult>${describeVersion(files.get(to)!)}</CopyObjectResult>`)
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())
  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  return `http://127.0.0.1:${address.port}`
}

beforeEach(async () => {
  files = new Map()
  savedCount = 0
  log = []
  duringCopy.mockReset()
  client = new S3Client({
    region: "auto",
    forcePathStyle: true,
    endpoint: await startBucket(),
    credentials: { accessKeyId: "key", secretAccessKey: "secret" }
  })
})

const start = (options: { copies?: boolean; isMerged?: boolean } = {}) =>
  copyIntoProject({
    client,
    bucket: "refracto",
    copies: true,
    isMerged: false,
    log: (line) => void log.push(line.trim()),
    ...options
  })

it("copies what is missing, and leaves the old files alone", async () => {
  save("images/a.png", "a picture")
  save(`${OLD}1.json`, "run 1")
  save(`${OLD}2.json`, "run 2")
  save(`${OLD}3 (ü).json`, "run 3")
  save("projects/another/runs/1.json", "a run of another project")
  const before = [...files]

  expect(await start({ copies: false })).toBe(true)
  expect([...files]).toEqual(before)
  expect(log.at(-1)).toBe("To copy: 4. Nothing was changed.")

  expect(await start()).toBe(true)
  expect([...files].slice(0, before.length)).toEqual(before)
  expect(files.size).toBe(before.length + 4)
  expect(read("betterapps/refracto/images/a.png")).toBe("a picture")
  expect(read(`${NEW}3 (ü).json`)).toBe("run 3")
})

it("copies a file again after its original has changed, and nothing else", async () => {
  save(`${OLD}1.json`, "run 1")
  save(`${OLD}2.json`, "run 2")
  await start()
  save(`${OLD}1.json`, "run 1, approved")
  duringCopy.mockClear()

  expect(await start()).toBe(true)
  expect(read(`${NEW}1.json`)).toBe("run 1, approved")
  expect(duringCopy.mock.calls).toEqual([[`${NEW}1.json`]])
})

it("keeps a file that is newer in the new folder, which is only normal after the merge", async () => {
  save(`${OLD}1.json`, "run 1")
  await start()
  save(`${NEW}1.json`, "run 1, approved in the new version")

  expect(await start({ isMerged: true })).toBe(true)
  expect(await start({ isMerged: false })).toBe(false)
  expect(await start({ isMerged: false, copies: false })).toBe(false)
  expect(read(`${NEW}1.json`)).toBe("run 1, approved in the new version")
})

it("keeps a file that someone saves in the new folder at the same moment", async () => {
  save(`${OLD}1.json`, "run 1")
  duringCopy.mockImplementationOnce((key) => save(key, "run 1, from the new version"))

  expect(await start({ isMerged: true })).toBe(true)
  expect(read(`${NEW}1.json`)).toBe("run 1, from the new version")
})

it("copies a file again when its original changes in the middle of the copy", async () => {
  save(`${OLD}1.json`, "run 1")
  duringCopy.mockImplementationOnce(() => save(`${OLD}1.json`, "run 1, approved"))

  expect(await start()).toBe(true)
  expect(read(`${NEW}1.json`)).toBe("run 1, approved")
})

it("gives up on a file that never stops changing, and says so", async () => {
  save(`${OLD}1.json`, "run")
  duringCopy.mockImplementation(() => save(`${OLD}1.json`, `${read(`${OLD}1.json`)}+`))

  expect(await start()).toBe(false)
  expect(log).toContain("Still to copy: 1")
})

it("goes on where it stopped", async () => {
  save(`${OLD}1.json`, "run 1")
  save(`${OLD}2.json`, "run 2")
  duringCopy.mockImplementation((key) => (key.endsWith("2.json") ? "refused" : undefined))

  await expect(start()).rejects.toThrow("AccessDenied")
  await vi.waitFor(() => expect(read(`${NEW}1.json`)).toBe("run 1"))
  duringCopy.mockReset()

  expect(await start()).toBe(true)
  expect(read(`${NEW}2.json`)).toBe("run 2")
  expect(duringCopy.mock.calls).toEqual([[`${NEW}2.json`]])
})

it("fails before the merge when it stopped while an original changed", async () => {
  save(`${OLD}1.json`, "run 1")
  save(`${OLD}2.json`, "run 2")
  duringCopy.mockImplementation((key) => {
    if (key.endsWith("2.json")) {
      return "refused"
    }

    return save(`${OLD}1.json`, "run 1, approved")
  })

  await expect(start()).rejects.toThrow("AccessDenied")
  await vi.waitFor(() => expect(read(`${NEW}1.json`)).toBe("run 1"))
  duringCopy.mockReset()

  expect(await start()).toBe(false)
  expect(log.at(-1)).toMatch(/^Old copies that look newer than their originals: 1\./)
})
