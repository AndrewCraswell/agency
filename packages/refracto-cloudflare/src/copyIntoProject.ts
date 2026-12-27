import { CopyObjectCommand, ListObjectsV2Command, S3Client, S3ServiceException } from "@aws-sdk/client-s3"

/**
 * Copies the files of this repository's own dashboard to where the next version looks for them. It never deletes anything. It
 * is only here for that one move, together with `refracto-copy-files.yml`, and both go away afterwards.
 */
const PROJECT = "betterapps/refracto/"

/** Runs come last, because they name files from the other folders. */
const FOLDERS = [
  { name: "Pictures", from: "images/", to: `${PROJECT}images/` },
  { name: "Small pictures", from: "previews/", to: `${PROJECT}previews/` },
  { name: "Storybooks", from: "projects/-better-apps-refracto/storybooks/", to: `${PROJECT}storybooks/` },
  { name: "Started runs", from: "projects/-better-apps-refracto/started/", to: `${PROJECT}started/` },
  { name: "Runs", from: "projects/-better-apps-refracto/runs/", to: `${PROJECT}runs/` }
]

const COPIES_AT_ONCE = 40
const ALREADY_CHANGED = 412

interface StoredFile {
  key: string
  version: string
  bytes: number
  changedAt: number
}

interface FileToCopy {
  from: StoredFile
  to: string
  /** What is there now. The copy only replaces this, and nothing that someone saves in the meantime. */
  replaces: StoredFile | undefined
}

/** Lists a folder, by the file's path inside it. */
async function listFiles(client: S3Client, bucket: string, folder: string): Promise<Map<string, StoredFile>> {
  const files = new Map<string, StoredFile>()
  let next: string | undefined

  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: folder, ContinuationToken: next })
    )

    for (const { Key, ETag, Size, LastModified } of page.Contents ?? []) {
      files.set(Key!.slice(folder.length), {
        key: Key!,
        version: ETag!,
        bytes: Size!,
        changedAt: LastModified!.getTime()
      })
    }

    next = page.NextContinuationToken
  } while (next)

  return files
}

/** A copy is newer than its original, unless the original has changed since. */
async function compare(client: S3Client, bucket: string, folder: { from: string; to: string }) {
  const [before, after] = await Promise.all([
    listFiles(client, bucket, folder.from),
    listFiles(client, bucket, folder.to)
  ])

  const missing: FileToCopy[] = []
  const outdated: FileToCopy[] = []
  let newer = 0

  for (const [path, from] of before) {
    const replaces = after.get(path)
    const file = { from, to: folder.to + path, replaces }

    if (!replaces) {
      missing.push(file)
    } else if (from.version !== replaces.version && from.changedAt > replaces.changedAt) {
      outdated.push(file)
    } else if (from.version !== replaces.version) {
      newer += 1
    }
  }

  return { all: [...before.values()], missing, outdated, newer }
}

/** Returns false when someone has saved the file in the new folder in the meantime. Theirs stays. */
async function copy(client: S3Client, bucket: string, { from, to, replaces }: FileToCopy): Promise<boolean> {
  const command = new CopyObjectCommand({
    Bucket: bucket,
    Key: to,
    CopySource: `${bucket}/${from.key.split("/").map(encodeURIComponent).join("/")}`
  })

  // Only R2 has these, so the library doesn't know them.
  const condition = replaces
    ? { "cf-copy-destination-if-match": replaces.version }
    : { "cf-copy-destination-if-none-match": "*" }

  command.middlewareStack.add(
    (send) => (step) => {
      if (hasHeaders(step.request)) {
        Object.assign(step.request.headers, condition)
      }

      return send(step)
    },
    { step: "build" }
  )

  try {
    await client.send(command)

    return true
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === ALREADY_CHANGED) {
      return false
    }

    throw error
  }
}

const hasHeaders = (request: unknown): request is { headers: Record<string, string> } =>
  request instanceof Object && "headers" in request

async function copyAll(client: S3Client, bucket: string, files: readonly FileToCopy[]): Promise<number> {
  const waiting = files.values()
  let kept = 0

  await Promise.all(
    Array.from({ length: COPIES_AT_ONCE }, async () => {
      for (const file of waiting) {
        kept += (await copy(client, bucket, file)) ? 0 : 1
      }
    })
  )

  return kept
}

const describe = (files: readonly StoredFile[]) => {
  const megabytes = files.reduce((sum, { bytes }) => sum + bytes, 0) / 1_000_000

  return `${files.length.toLocaleString("en")} (${megabytes.toLocaleString("en", { maximumFractionDigits: 1 })} MB)`
}

export interface CopyOptions {
  client: S3Client
  bucket: string
  /** Without this, it only says what it would do. */
  copies: boolean
  /** Anyone can read the log on GitHub, so it only gets numbers. */
  log: (line: string) => void
}

/** Returns how many files are still to be copied. */
export async function copyIntoProject({ client, bucket, copies, log }: CopyOptions): Promise<number> {
  let left = 0

  for (const folder of FOLDERS) {
    const { all, missing, outdated, newer } = await compare(client, bucket, folder)
    log(`${folder.name}: ${describe(all)}`)
    log(`  Missing in the new folder: ${describe(missing.map(({ from }) => from))}`)
    log(`  Changed since they were copied: ${describe(outdated.map(({ from }) => from))}`)
    log(`  Newer in the new folder, so they stay: ${newer.toLocaleString("en")}`)

    if (copies) {
      const startedAt = Date.now()
      const kept = await copyAll(client, bucket, [...missing, ...outdated])
      log(`  Copied in ${Math.round((Date.now() - startedAt) / 1000)} s. Saved by someone else meanwhile: ${kept}`)
    }

    const rest = copies ? await compare(client, bucket, folder) : { missing, outdated }
    left += rest.missing.length + rest.outdated.length
  }

  log(copies ? `Still to copy: ${left}` : `To copy: ${left}. Nothing was changed.`)

  return left
}

if (import.meta.main) {
  try {
    const left = await copyIntoProject({
      // The address and the keys come from the environment.
      client: new S3Client({ region: "auto", forcePathStyle: true }),
      bucket: process.env.BUCKET ?? "",
      copies: process.argv[2] === "copy",
      log: (line) => process.stdout.write(`${line}\n`)
    })

    process.exitCode = process.argv[2] === "copy" && left > 0 ? 1 : 0
  } catch (error) {
    // The whole error could contain the bucket's address.
    console.error(
      `The copy stopped (${error instanceof Error ? error.name : "unknown"}). It is safe to start it again.`
    )
    process.exitCode = 1
  }
}
