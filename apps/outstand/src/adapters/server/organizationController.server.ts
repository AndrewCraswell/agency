import { z } from "zod"
import type { OrganizationService } from "../../application/organization"
import type { Snapshot } from "../../application/ports"
import { applyChanges } from "../../application/resourceChanges.ts"
import { parsePatch } from "../../application/resourcePatch.ts"
import { cloudChangesAllowed } from "../../domain/cloudMedia.ts"
import type { Organization } from "../../domain/model"
import { failed, problem } from "./http.server.ts"

export async function patchResources(
  resource: string,
  request: Request,
  service: OrganizationService,
  state: Snapshot,
  visible: Organization,
  demo: boolean
) {
  const url = new URL(request.url)

  if (url.search) {
    return problem("Check the query parameters.", 400)
  }

  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
    return problem("Use JSON.", 415)
  }

  const raw = await request.text()

  if (raw.length > 4000000) {
    return problem("Workspace too large", 413)
  }

  let input: z.infer<ReturnType<typeof z.json>>

  try {
    input = z.json().parse(JSON.parse(raw))
  } catch {
    return problem("Check your changes", 400)
  }

  const changes = parsePatch(resource, input)

  if (!changes) {
    return problem("Check your changes", 400)
  }

  const tag = /^"(0|[1-9]\d*)"$/.exec(request.headers.get("If-Match") ?? "")

  if (!tag) {
    return problem("Provide the current revision.", 428)
  }

  const since = Number(tag[1])

  if (since > state.revision || (!changes.length && since < state.revision)) {
    return problem("Organization changed in another tab", 412)
  }

  const document = applyChanges(visible, changes, demo)

  if (!document) {
    return problem("Check your changes", 400)
  }

  const local = ["localhost", "127.0.0.1"].includes(url.hostname)

  if (!cloudChangesAllowed(visible, document, local)) {
    return problem(
      local ? "Reopen the source and import a new copy." : "Cloud imports are available only in the local sandbox.",
      403
    )
  }

  const saved = await service.apply(state, document, since)

  if ("failure" in saved) {
    if (saved.failure === "conflict") {
      return problem("Organization changed in another tab", 412)
    }

    return failed(saved)
  }

  if (saved.revision !== since + 1) {
    const updated = await service.open()

    return Response.json(
      { ...updated, document: await service.read(updated.document), alerts: saved.alerts, audit: saved.audit },
      { headers: { "Cache-Control": "private, no-store" } }
    )
  }

  return Response.json(saved, { headers: { "Cache-Control": "private, no-store", ETag: '"' + saved.revision + '"' } })
}
