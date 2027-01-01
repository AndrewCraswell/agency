import { imagesIn, runsIn } from "../adapters/objectStorage.ts"
import { MAX_PUBLICATION } from "../adapters/reviewPublisher.ts"
import type { ObjectStore } from "../contracts/objectStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { publishMeasuredRun } from "../engine/measurePictures.ts"
import { listPictures } from "../listPictures.ts"

/** This payload comes only from the trusted joining workflow, after validating parts and assigning their origin. */
export async function publishReview(
  objects: ObjectStore,
  request: Request,
  confirm: (hashes: string[]) => Promise<Set<string>>
) {
  if (!request.body) {
    return new Response(null, { status: 400 })
  }

  const stream = request.body.pipeThrough(new DecompressionStream("gzip"))
  const reader = stream.getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0

  for (;;) {
    const { done, value } = await reader.read()

    if (done) {
      break
    }

    size += value.byteLength

    if (size > MAX_PUBLICATION) {
      await reader.cancel()

      return new Response(null, { status: 413 })
    }

    parts.push(new Uint8Array(value))
  }

  const [head, pages]: [RunRecord, StoryResult[][]] = JSON.parse(await new Blob(parts).text())

  if (!head.pullRequest || !/^[\w-]+$/.test(head.id) || head.results.length || !Array.isArray(pages)) {
    return new Response(null, { status: 400 })
  }

  const hashes = [...new Set(pages.flatMap((results) => results.flatMap(listPictures)))]

  if (hashes.some((hash) => !/^[a-f0-9]{64}$/.test(hash))) {
    return new Response(null, { status: 400 })
  }

  const available = await confirm(hashes)

  if (hashes.some((hash) => !available.has(hash))) {
    return new Response(null, { status: 409 })
  }

  const blobs = { ...imagesIn(objects), inventory: async () => (hash: string) => available.has(hash) }
  const records = runsIn(objects)
  await publishMeasuredRun(
    {
      async saveRun(run, slices) {
        async function* checked() {
          if (slices) {
            for await (const slice of slices) {
              if (slice.missingPictures?.length) {
                throw new Error("A review image is missing.")
              }

              yield slice
            }
          }
        }

        await records.saveRun(run, checked())
      }
    },
    { blobs },
    head,
    async function* () {
      for (const results of pages) {
        yield { ...head, results }
      }
    }
  )

  return new Response(null, { status: 204 })
}
