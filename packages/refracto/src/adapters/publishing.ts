import { z } from "zod"
import type { DeletableObjects } from "../contracts/objectStore.ts"
import type { RepositoryHost } from "../contracts/repositoryHost.ts"
import { findWorkflowRun } from "../workflowRunId.ts"
import { RUNS, STARTED, nameFor } from "./objectStorage.ts"
import { publishPreview } from "./previewRetention.ts"
import { projectFiles, type ProjectPlace } from "./projectObjects.ts"
import { ASSETS, manifestKey } from "./storybookKeys.ts"

interface Target extends ProjectPlace {
  repository: string
  repositoryId: string
  folder: string
}

const optionsSchema = z.strictObject({
  contentType: z.string().regex(/^[\w.+-]+\/[\w.+-]+(?:; charset=utf-8)?$/),
  replaces: z.string().max(128).optional(),
  createOnly: z.boolean().optional(),
  isImmutable: z.boolean().optional()
})

const image = /^images\/[a-f0-9]{64}\.png$/
const allowed = /^(?:previews\/[a-f0-9]{64}\.webp|(?:run-slices|storybook-assets)\/[a-f0-9]{64})$/
const index = /^(?:branch-runs\/[a-f0-9]{64}|pull-request-runs\/\d+)$/
const reply = (status: number) => new Response(null, { status, headers: { "x-refracto-publish": "1" } })
const missing = () => new Response(null, { status: 404, headers: { "x-refracto-missing": "1" } })

/** The workflow proves the repository. Only the dashboard can choose the organization and bucket prefix. */
export function publishing(
  address: string,
  objects: DeletableObjects,
  find: (id: string | null) => Promise<Target | null>,
  farmAddress: string | undefined,
  verify: RepositoryHost["checkProof"]
) {
  return async (request: Request): Promise<Response | null> => {
    const url = new URL(request.url)
    const route = /^(?:\/projects\/([a-z0-9]{1,20}))?\/api\/(capture|publish)$/.exec(url.pathname)

    if (!route) {
      return null
    }

    const token = request.headers.get("authorization")?.match(/^Bearer ([^ ]+)$/)?.[1]

    if (!token || url.origin !== new URL(address).origin) {
      return reply(401)
    }

    const capture = route[2] === "capture"
    const audience = url.origin + url.pathname.slice(0, url.pathname.lastIndexOf("/api/"))

    const who = await verify(token, audience, capture ? "capture" : "publish").catch(() => null)

    if (!who) {
      return reply(403)
    }

    const project = await find(route[1] ?? null)
    const params = url.searchParams

    if (
      !project ||
      project.repository.toLowerCase() !== who.path.toLowerCase() ||
      project.repositoryId !== who.id ||
      params.get("folder") !== (project.folder === "." ? "" : project.folder)
    ) {
      return reply(403)
    }

    if (capture) {
      if (request.method !== "GET") {
        return reply(405)
      }

      return Response.json(
        { organization: project.organization, project: project.project, address: farmAddress ?? null },
        { headers: { "cache-control": "no-store" } }
      )
    }

    const run = params.get("run") ?? ""
    const key = params.get("key") ?? ""

    if (findWorkflowRun(run) === null) {
      return reply(400)
    }

    const files = projectFiles(objects, project)

    if (request.method === "POST") {
      if (key === "preview") {
        const number = z.coerce.number().int().positive().safeParse(params.get("number"))

        if (!number.success || !(await files.has(manifestKey(run)))) {
          return reply(400)
        }

        return reply((await publishPreview(files, number.data, run)) === "superseded" ? 202 : 204)
      }

      const limit = z.coerce.number().int().min(1).max(1000).safeParse(params.get("limit"))
      const after = params.get("after") ?? undefined

      if (
        !limit.success ||
        (key !== "images/" && key !== ASSETS) ||
        (after !== undefined && (!after.startsWith(key) || !(allowed.test(after) || image.test(after))))
      ) {
        return reply(400)
      }

      return Response.json(await files.list(key, limit.data, after), { headers: { "x-refracto-publish": "1" } })
    }

    const name = nameFor(run)

    if (
      key !== RUNS + name &&
      key !== STARTED + name &&
      key !== manifestKey(run) &&
      !allowed.test(key) &&
      !image.test(key) &&
      !(key.endsWith("/" + name) && index.test(key.slice(0, -name.length - 1)))
    ) {
      return reply(403)
    }

    switch (request.method) {
      case "HEAD":
        return (await files.has(key)) ? reply(204) : missing()
      case "GET": {
        const length = params.get("length")

        const size = z.coerce
          .number()
          .int()
          .positive()
          .max(1024 * 1024)
          .safeParse(length)

        if (length !== null && !size.success) {
          return reply(400)
        }

        const item = await files.read(key, size.data)

        return item
          ? new Response(Buffer.from(item.bytes), {
              headers: {
                etag: item.version,
                "x-refracto-publish": "1",
                "content-type": "application/octet-stream",
                "cache-control": "no-store"
              }
            })
          : missing()
      }

      case "PUT": {
        let options: unknown

        try {
          options = JSON.parse(params.get("options") ?? "null")
        } catch {
          return reply(400)
        }

        const parsed = optionsSchema.safeParse(options)

        if (!parsed.success) {
          return reply(400)
        }

        const saved = await files.write(key, await request.bytes(), {
          ...parsed.data,
          ...(key === RUNS + name && { createOnly: true })
        })

        if (!saved && key === RUNS + name) {
          return reply(409)
        }

        return reply(saved ? 201 : 204)
      }

      default:
        return reply(405)
    }
  }
}
