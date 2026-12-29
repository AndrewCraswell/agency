import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { testObjectStore } from "@better-apps/refracto/contract-tests/objectStoreContract"
import { expect, it, onTestFinished } from "vite-plus/test"
import { r2 } from "./r2.ts"

const FOLDER = "/shop/"
const MOST_LISTED = 2

/** Stands in for R2's S3 address: keeps objects in memory, and answers the way S3 does. It lists two at a time. */
async function startFakeBucket() {
  const objects = new Map<string, Buffer>()
  const headers: (string | undefined)[] = []
  const versionOf = (bytes: Buffer) => `"${createHash("md5").update(bytes).digest("hex")}"`

  const server = createServer(async (request, response) => {
    const { method = "", url = "" } = request
    const { pathname, searchParams } = new URL(url, "http://localhost")
    const key = decodeURIComponent(pathname.slice(FOLDER.length))
    const stored = objects.get(key)

    const refuse = (status: number, code: string) =>
      response
        .writeHead(status, { "content-type": "application/xml" })
        .end(method === "HEAD" ? undefined : `<Error><Code>${code}</Code><Message>${code}</Message></Error>`)

    if (!request.headers.authorization?.startsWith("AWS4-HMAC-SHA256 Credential=key/")) {
      refuse(403, "AccessDenied")
    } else if (method === "PUT") {
      const bytes = Buffer.concat(await Array.fromAsync(request))
      const expected = request.headers["if-match"]
      headers.push(request.headers["cache-control"])

      if (expected && (!stored || versionOf(stored) !== expected)) {
        refuse(412, "PreconditionFailed")
      } else {
        objects.set(key, bytes)
        response.writeHead(200, { etag: versionOf(bytes) }).end()
      }
    } else if (searchParams.has("list-type")) {
      const after = searchParams.get("continuation-token") ?? searchParams.get("start-after") ?? ""

      const matching = [...objects.keys()]
        .filter((name) => name.startsWith(searchParams.get("prefix") ?? "") && name > after)
        .toSorted()

      const listed = matching.slice(0, Math.min(Number(searchParams.get("max-keys")), MOST_LISTED))
      const next = listed.length < matching.length ? listed.at(-1) : undefined
      response
        .writeHead(200, { "content-type": "application/xml" })
        .end(
          `<ListBucketResult>${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ""}${listed
            .map((name) => `<Contents><Key>${name}</Key><ETag>${versionOf(objects.get(name)!)}</ETag></Contents>`)
            .join("")}</ListBucketResult>`
        )
    } else if (stored) {
      response
        .writeHead(200, { "content-length": stored.length, etag: versionOf(stored) })
        .end(method === "HEAD" ? undefined : stored)
    } else {
      refuse(404, "NoSuchKey")
    }
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())
  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  const endpoint = `http://127.0.0.1:${address.port}`

  return {
    headers,
    store: r2({ accountId: "account", bucket: "shop", accessKeyId: "key", secretAccessKey: "secret", endpoint })
  }
}

testObjectStore("r2", async () => (await startFakeBucket()).store)

it("lets browsers keep only what never changes", async () => {
  const { headers, store } = await startFakeBucket()
  await store.write("image.png", new Uint8Array([1]), { contentType: "image/png", isImmutable: true })
  await store.write("run.json", new Uint8Array([1]), { contentType: "application/json" })

  expect(headers).toEqual(["public, max-age=31536000, immutable", undefined])
})
