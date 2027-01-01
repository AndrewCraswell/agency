import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException
} from "@aws-sdk/client-s3"
import type { DeletableObjects, ObjectVersion } from "@better-apps/refracto/contracts/objectStore"
import { pack, unpack } from "./packedObjects.ts"

const VERSION_CHANGED = 412

/** The most that R2 lists at once. */
const PAGE_SIZE = 1000

export interface R2Options {
  accountId: string
  bucket: string
  /** From an R2 API token that can read and write objects in this bucket only. */
  accessKeyId: string
  secretAccessKey: string
  /** Defaults to the account's own address. A bucket with a jurisdiction, such as the EU, has another one. */
  endpoint?: string
}

/** Reads the bucket and its keys from the environment, where CI services put secrets. */
export function r2FromEnvironment(environment: Readonly<Record<string, string | undefined>>): DeletableObjects {
  const read = (name: string) => {
    const value = environment[name]

    if (!value) {
      throw new Error(`Set ${name} to use Cloudflare R2.`)
    }

    return value
  }

  return r2({
    accountId: read("R2_ACCOUNT_ID"),
    bucket: read("R2_BUCKET"),
    accessKeyId: read("R2_ACCESS_KEY_ID"),
    secretAccessKey: read("R2_SECRET_ACCESS_KEY")
  })
}

/** Keeps files in a Cloudflare R2 bucket, from anywhere outside Cloudflare. */
export function r2({ accountId, bucket, accessKeyId, secretAccessKey, ...options }: R2Options): DeletableObjects {
  const { endpoint = `https://${accountId}.r2.cloudflarestorage.com` } = options

  const client = new S3Client({
    region: "auto",
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey }
  })

  const locate = (key: string) => ({ Bucket: bucket, Key: key })

  const store: DeletableObjects = {
    conditionalCreate: true,
    name: "Cloudflare R2",
    async delete(keys) {
      for (let start = 0; start < keys.length; start += PAGE_SIZE) {
        const Objects = keys.slice(start, start + PAGE_SIZE).map((Key) => ({ Key }))
        const result = await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects, Quiet: true } }))

        if (result.Errors?.length) {
          throw new Error("R2 could not delete every object.")
        }
      }
    },
    async has(key) {
      try {
        await client.send(new HeadObjectCommand(locate(key)))

        return true
      } catch (error) {
        if (error instanceof NotFound) {
          return false
        }

        throw error
      }
    },
    async read(key, length) {
      const range = length === undefined ? undefined : `bytes=0-${length - 1}`

      try {
        const { Body, ETag, Metadata } = await client.send(new GetObjectCommand({ ...locate(key), Range: range }))

        return unpack({ bytes: await Body!.transformToByteArray(), version: ETag! }, Metadata, length, () =>
          store.read(key)
        )
      } catch (error) {
        if (error instanceof NoSuchKey) {
          return null
        }

        throw error
      }
    },
    async write(key, bytes, { contentType, isImmutable, replaces, createOnly }) {
      const packed = isImmutable ? await pack(bytes, contentType) : { bytes, metadata: undefined }

      try {
        await client.send(
          new PutObjectCommand({
            ...locate(key),
            Body: packed.bytes,
            Metadata: packed.metadata,
            ContentType: contentType,
            CacheControl: isImmutable ? "public, max-age=31536000, immutable" : undefined,
            IfMatch: replaces,
            IfNoneMatch: createOnly ? "*" : undefined
          })
        )

        return true
      } catch (error) {
        if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === VERSION_CHANGED) {
          return false
        }

        throw error
      }
    },
    async list(prefix, limit, after) {
      const found: ObjectVersion[] = []
      let next: string | undefined

      do {
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            MaxKeys: Math.min(limit - found.length, PAGE_SIZE),
            ContinuationToken: next,
            StartAfter: after
          })
        )

        found.push(...(page.Contents ?? []).map(({ Key, ETag }) => ({ key: Key!, version: ETag! })))
        next = page.NextContinuationToken
      } while (next && found.length < limit)

      return found
    }
  }

  return store
}
