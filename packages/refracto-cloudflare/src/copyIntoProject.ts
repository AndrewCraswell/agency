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

/** Something can change again while it is copied again. */
const MOST_ROUNDS = 5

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

/**
 * A copy is newer than its original, unless the original has changed since. When it changed in the middle of the copy, the times
 * say the opposite, so this has to know which versions are our own copies.
 */
async function compare(
  client: S3Client,
  bucket: string,
  folder: { from: string; to: string },
  ownCopies: ReadonlyMap<string, string>
) {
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
    } else if (from.version === replaces.version) {
      continue
    } else if (from.changedAt > replaces.changedAt || ownCopies.get(file.to) === replaces.version) {
      outdated.push(file)
    } else {
      newer += 1
    }
  }

  return { all: [...before.values()], missing, outdated, newer }
}

/** Returns the copy's version, or null when someone has saved the file in the new folder in the meantime. Theirs stays. */
async function copy(client: S3Client, bucket: string, { from, to, replaces }: FileToCopy): Promise<string | null> {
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
    const { CopyObjectResult } = await client.send(command)

    return CopyObjectResult?.ETag ?? from.version
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === ALREADY_CHANGED) {
      return null
    }

    throw error
  }
}

const hasHeaders = (request: unknown): request is { headers: Record<string, string> } =>
  request instanceof Object && "headers" in request

/** Returns the versions of the copies, by where they are. */
async function copyAll(client: S3Client, bucket: string, files: readonly FileToCopy[]): Promise<Map<string, string>> {
  const waiting = files.values()
  const copies = new Map<string, string>()

  await Promise.all(
    Array.from({ length: COPIES_AT_ONCE }, async () => {
      for (const file of waiting) {
        const version = await copy(client, bucket, file)

        if (version) {
          copies.set(file.to, version)
        }
      }
    })
  )

  return copies
}

const describe = (files: readonly StoredFile[]) => {
  const megabytes = files.reduce((sum, { bytes }) => sum + bytes, 0) / 1_000_000

  return `${files.length.toLocaleString("en")} (${megabytes.toLocaleString("en", { maximumFractionDigits: 1 })} MB)`
}

const countWaiting = (found: { missing: readonly FileToCopy[]; outdated: readonly FileToCopy[] }) =>
  found.missing.length + found.outdated.length

export interface CopyOptions {
  client: S3Client
  bucket: string
  /** Without this, it only says what it would do. */
  copies: boolean
  /**
   * Whether the change that looks in the new folder is merged. Until then, nobody else writes there, so a file that is newer
   * there is a copy that was interrupted while its original changed.
   */
  isMerged: boolean
  /** Anyone can read the log on GitHub, so it only gets numbers. */
  log: (line: string) => void
}

/** Returns false when something needs another look. */
export async function copyIntoProject({ client, bucket, copies, isMerged, log }: CopyOptions): Promise<boolean> {
  let left = 0
  let newer = 0

  for (const folder of FOLDERS) {
    const ownCopies = new Map<string, string>()
    let found = await compare(client, bucket, folder, ownCopies)
    log(`${folder.name}: ${describe(found.all)}`)
    log(`  Missing in the new folder: ${describe(found.missing.map(({ from }) => from))}`)
    log(`  Changed since they were copied: ${describe(found.outdated.map(({ from }) => from))}`)
    log(`  Newer in the new folder, so they stay: ${found.newer.toLocaleString("en")}`)

    for (let round = 1; copies && round <= MOST_ROUNDS && countWaiting(found) > 0; round += 1) {
      const startedAt = Date.now()
      const done = await copyAll(client, bucket, [...found.missing, ...found.outdated])
      const kept = countWaiting(found) - done.size
      log(`  Copied in ${Math.round((Date.now() - startedAt) / 1000)} s. Saved by someone else meanwhile: ${kept}`)
      done.forEach((version, path) => ownCopies.set(path, version))
      found = await compare(client, bucket, folder, ownCopies)
    }

    left += countWaiting(found)
    newer += found.newer
  }

  log(copies ? `Still to copy: ${left}` : `To copy: ${left}. Nothing was changed.`)

  if (!isMerged && newer > 0) {
    log(`Old copies that look newer than their originals: ${newer}. Don't merge the change before they are right.`)
  }

  return (!copies || left === 0) && (isMerged || newer === 0)
}

if (import.meta.main) {
  try {
    const isRight = await copyIntoProject({
      // The address and the keys come from the environment.
      client: new S3Client({ region: "auto", forcePathStyle: true }),
      bucket: process.env.BUCKET ?? "",
      copies: process.argv[2] === "copy",
      isMerged: process.argv[3] === "after-merge",
      log: (line) => process.stdout.write(`${line}\n`)
    })

    process.exitCode = isRight ? 0 : 1
  } catch (error) {
    // The whole error could contain the bucket's address.
    console.error(
      `The copy stopped (${error instanceof Error ? error.name : "unknown"}). It is safe to start it again.`
    )
    process.exitCode = 1
  }
}
