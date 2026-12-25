import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import { apiProblem } from "./http.server.ts"
import type { Access } from "./organizationRoutes.server"

export const pagination = {
  limit: z
    .string()
    .regex(/^[1-9][0-9]{0,2}$/)
    .transform(Number)
    .pipe(z.number().max(100))
    .default(25),
  cursor: z
    .string()
    .regex(/^[a-f0-9]{64}-[0-9]{1,9}$/)
    .optional()
}

export async function slicePage<T extends { id: string }, Item>(
  access: Access,
  url: URL,
  rows: T[],
  query: { limit: number; cursor?: string },
  project: (item: T) => Item,
  counts?: Record<string, number>
) {
  const { actor, headers } = access
  const filters = new URLSearchParams(url.searchParams)
  filters.delete("cursor")
  filters.sort()

  const fingerprint = await hash(
    JSON.stringify([access.organizationId, actor, url.pathname, filters.toString(), rows.map((r) => r.id)])
  )

  const [scope, position] = query.cursor?.split("-") ?? [fingerprint, "0"]
  const offset = Number(position)

  if (scope !== fingerprint || offset > rows.length) {
    return apiProblem(400, "invalid_query", "Check the cursor.", headers)
  }

  const end = offset + query.limit
  url.searchParams.set("cursor", fingerprint + "-" + end)
  const next = end < rows.length ? url.pathname + url.search : undefined

  return Response.json({ items: await Promise.all(rows.slice(offset, end).map(project)), counts, next }, { headers })
}
