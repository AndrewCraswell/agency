import { importMetrics } from "../../application/importMetrics.ts"
import type { ResourceWriter, Snapshot } from "../../application/ports"
import { maximumFileSize, syncRequest } from "../../domain/analytics.ts"
import { failed, problem, reply } from "./http.server.ts"
import { readSample } from "./sampleAnalytics.server.ts"

export async function refreshAnalytics(request: Request, repository: ResourceWriter, state: Snapshot) {
  if (request.method !== "POST" || !["127.0.0.1", "localhost"].includes(new URL(request.url).hostname)) {
    return problem("Only the local sample supports importing results.", 403)
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return problem("Choose a JSON file.", 415)
  }

  const raw = await request.text()

  if (raw.length > maximumFileSize + 1024) {
    return problem("Choose a JSON file smaller than 1 MB.", 413)
  }

  let parsed

  try {
    parsed = syncRequest.safeParse(JSON.parse(raw))
  } catch {
    return problem("Check the JSON format and try again.")
  }

  if (!parsed.success) {
    return problem("Check the file format and measurement fields.")
  }

  const result = await importMetrics(repository, state, parsed.data, new Date(), readSample)

  return "failure" in result ? failed(result) : reply(result)
}
