import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import type { Job, Outcome, Publisher } from "../../application/dispatch"
import { deliveries, providerReceipts } from "../../db/schema.ts"
import { https } from "../../domain/connections.ts"
import { channelTransport, ProviderError } from "./channelTransport.ts"
import { publicationRequest, type MediaUrl } from "./publicationRequest.ts"

const identifier = z.string().min(1).max(512)
const blog = z.object({ id: identifier, accountId: identifier })

const article = z.object({
  id: identifier,
  blogId: identifier,
  platform: z.string(),
  isPublished: z.boolean(),
  status: z.string(),
  url: https.nullish()
})

const post = z.object({
  id: identifier,
  externalId: identifier.nullish(),
  platforms: z
    .array(
      z.object({
        platform: z.string(),
        accountId: identifier,
        status: z.string(),
        platformPostId: identifier.nullish(),
        platformPostUrl: https.nullish()
      })
    )
    .length(1)
})

type Transport = ReturnType<typeof channelTransport>

type RequestData = ReturnType<typeof publicationRequest>

function recorded(job: Job, request: RequestData) {
  return JSON.stringify({ attempt: job.attempt, path: request.path, body: request.body })
}

export function zernioPublisher(db: D1Database, transport: (job: Job) => Transport, media: MediaUrl): Publisher {
  const orm = drizzle(db)

  async function save(job: Job, request: RequestData, remoteId: string, platformPostId?: string | null) {
    const row = { remoteId, platformPostId: platformPostId ?? null, request: recorded(job, request) }
    const { organizationId, id } = job

    const saved = await orm
      .insert(providerReceipts)
      .select(sql`select organization_id,id,${remoteId},${row.platformPostId},${row.request}
      from ${deliveries} where organization_id=${organizationId} and id=${id} and lease=${job.lease} and attempt=${job.attempt}`)
      .onConflictDoUpdate({ target: [providerReceipts.organizationId, providerReceipts.delivery], set: row })
      .returning()
      .get()

    if (!saved) {
      throw new Error("Lost delivery lease")
    }
  }

  async function result(job: Job, request: RequestData, value: z.infer<typeof post>): Promise<Outcome> {
    const [target] = value.platforms

    if (
      value.externalId !== job.attempt ||
      target.accountId !== job.destination ||
      target.platform !== request.platform
    ) {
      return { state: "needs_review" }
    }

    await save(job, request, value.id, target.platformPostId)

    switch (target.status) {
      case "published":
        return target.platformPostUrl ? { state: "published", url: target.platformPostUrl } : { state: "needs_review" }
      case "failed":
      case "cancelled":
        return { state: "failed", retryable: false }
      case "pending":
      case "processing":
      case "uploading":
        return { state: "unknown" }
      default:
        return { state: "needs_review" }
    }
  }

  async function blogResult(job: Job, request: RequestData, value: z.infer<typeof article>): Promise<Outcome> {
    if (value.blogId !== request.blogId || value.platform !== request.platform) {
      return { state: "needs_review" }
    }

    await save(job, request, value.id, value.id)

    if (value.status === "publish" && value.isPublished && value.url) {
      return { state: "published", url: value.url }
    }

    return { state: ["future", "pending"].includes(value.status) ? "unknown" : "needs_review" }
  }

  async function reconcile(job: Job): Promise<Outcome> {
    const request = publicationRequest(job, media)
    const api = transport(job)

    const receipt = await orm
      .select()
      .from(providerReceipts)
      .where(and(eq(providerReceipts.organizationId, job.organizationId), eq(providerReceipts.delivery, job.id)))
      .get()

    const sameAttempt = receipt && receipt.request === recorded(job, request)

    if (request.blogId) {
      if (!sameAttempt) {
        return { state: "needs_review" }
      }

      const value = await api.call(request.path + "/" + encodeURIComponent(receipt.remoteId), article)

      return value.id === receipt.remoteId ? blogResult(job, request, value) : { state: "needs_review" }
    }

    if (sameAttempt) {
      const value = await api.call("posts/" + encodeURIComponent(receipt.remoteId), post)

      return value.id === receipt.remoteId ? result(job, request, value) : { state: "needs_review" }
    }

    // A response may have been lost before the provider ID was persisted.
    const matches = await api.list("posts", post, { externalId: job.attempt, accountId: job.destination })

    return matches.length === 1 ? result(job, request, matches[0]) : { state: "needs_review" }
  }

  return {
    async send(job) {
      let request: RequestData

      try {
        request = publicationRequest(job, media)
      } catch {
        return { state: "failed", retryable: false }
      }

      const api = transport(job)

      try {
        if (request.blogId) {
          const site = await api.call("blogs/" + encodeURIComponent(request.blogId), blog)

          if (site.accountId !== job.destination || site.id !== request.blogId) {
            return { state: "failed", retryable: false }
          }

          const value = await api.call(request.path, article, "POST", request.body, job.attempt)

          return blogResult(job, request, value)
        }

        const value = await api.call(request.path, post, "POST", request.body, job.attempt)
        const state = await result(job, request, value)

        return state.state === "unknown" ? reconcile(job) : state
      } catch (error) {
        if (error instanceof ProviderError && error.status < 500 && error.status !== 409) {
          return { state: "failed", retryable: error.status === 429 }
        }

        return { state: "unknown" }
      }
    },
    reconcile
  }
}
