import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import type { Job } from "../../application/dispatch"
import { deliveries, deliveryFaults, simulatedReceipts } from "../../db/schema.ts"
import { platformByName } from "../../domain/model.ts"
import { channelTransport } from "./channelTransport.ts"
import { simulatedBlog } from "./simulation.server.ts"
import { zernioPublisher } from "./zernioPublishing.server.ts"

const social = z.object({
  publishNow: z.literal(true),
  externalId: z.string(),
  platforms: z.array(z.object({ accountId: z.string(), platform: z.string() })).length(1)
})

const article = z.object({ isPublished: z.literal(true), title: z.string().min(1), bodyHtml: z.string().min(1) })

function localTransport(db: D1Database, job: Job): typeof fetch {
  const orm = drizzle(db)
  const { id, organizationId, attempt, destination } = job
  const platform = platformByName.get(job.platform)
  const remoteId = "post-" + attempt
  const platformPostId = "network-" + id
  const missing = () => new Response(null, { status: 404 })
  const url = "https://simulation.invalid/deliveries/" + id

  function published(status: string) {
    return {
      id: remoteId,
      externalId: attempt,
      platforms: [
        {
          accountId: destination,
          platform,
          status,
          platformPostId: status === "published" ? platformPostId : null,
          platformPostUrl: status === "published" ? url : null
        }
      ]
    }
  }

  return async (input, init) => {
    const endpoint = new URL(input instanceof Request ? input.url : String(input))
    const [, , resource, identifier, child] = endpoint.pathname.split("/")
    const blogId = decodeURIComponent(identifier ?? "")
    const blog = resource === "blogs" && !!blogId

    if (blog && blogId !== simulatedBlog(destination).id) {
      return missing()
    }

    if (init?.method === "GET") {
      if (blog && !child) {
        return Response.json(simulatedBlog(destination))
      }

      const receipt = await orm
        .select()
        .from(simulatedReceipts)
        .where(and(eq(simulatedReceipts.organizationId, organizationId), eq(simulatedReceipts.delivery, id)))
        .get()

      if (resource === "posts" && !identifier) {
        const match =
          receipt &&
          endpoint.searchParams.get("externalId") === attempt &&
          endpoint.searchParams.get("accountId") === destination

        return Response.json({ data: match ? [published("published")] : [], pagination: { hasMore: false } })
      }

      return receipt && resource === "posts" && identifier === remoteId
        ? Response.json(published("published"))
        : missing()
    }

    if (init?.method !== "POST" || new Headers(init.headers).get("Idempotency-Key") !== attempt) {
      return missing()
    }

    const body = JSON.parse(z.string().parse(init.body))

    if (blog && child === "articles") {
      if (!article.safeParse(body).success) {
        return new Response(null, { status: 422 })
      }
    } else {
      const parsed = social.safeParse(body)

      if (
        resource !== "posts" ||
        !parsed.success ||
        parsed.data.externalId !== attempt ||
        parsed.data.platforms[0].accountId !== destination ||
        parsed.data.platforms[0].platform !== platform
      ) {
        return new Response(null, { status: 422 })
      }
    }

    const owned = sql`organization_id=${organizationId} and id=${id} and lease=${job.lease} and state='sending'`

    const fault = await orm
      .delete(deliveryFaults)
      .where(
        and(
          eq(deliveryFaults.organizationId, organizationId),
          eq(deliveryFaults.delivery, id),
          sql`exists(select 1 from ${deliveries} where ${owned})`
        )
      )
      .returning()
      .get()

    if (fault?.outcome === "retry" || fault?.outcome === "reject") {
      return new Response(null, { status: fault.outcome === "retry" ? 429 : 422 })
    }

    await orm
      .insert(simulatedReceipts)
      .select(sql`select organization_id,id,${url} from ${deliveries} where ${owned}`)
      .onConflictDoNothing()

    if (fault?.outcome === "timeout") {
      throw new Error("Simulated timeout")
    }

    return blog
      ? Response.json({ id: remoteId, platform, blogId, url, status: "publish", isPublished: true }, { status: 201 })
      : Response.json(published("processing"), { status: 202 })
  }
}

export function sandboxPublisher(db: D1Database) {
  return zernioPublisher(
    db,
    (job) => channelTransport("simulation", localTransport(db, job)),
    (job, asset, crop) => {
      const url = new URL("https://simulation.invalid/media/" + job.id + "/" + encodeURIComponent(asset))

      if (crop) {
        url.searchParams.set("crop", JSON.stringify(crop))
      }

      return url.href
    }
  )
}
