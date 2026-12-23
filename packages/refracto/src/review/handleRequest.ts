import { match, P } from "ts-pattern"
import { z } from "zod"
import { NotImplementedError } from "./notImplemented.ts"
import { search } from "./search.ts"
import type { ReviewSource } from "./source.ts"

const verdictSchema = z.enum(["approved", "rejected"])
const submissionSchema = z.object({
  verdicts: z.record(z.string(), verdictSchema),
  acceptedIssues: z.record(z.string(), z.record(z.string(), z.string())),
  note: z.string()
})
const commentSchema = z.object({
  changeId: z.string(),
  shotId: z.string(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  text: z.string().trim().min(1)
})
const areaSchema = z.object({
  changeId: z.string(),
  shotId: z.string(),
  area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  isIgnored: z.boolean()
})
const settingsSchema = z.object({
  ignoreBelowPercent: z.number().min(0),
  flakyAfterRuns: z.int().positive().nullable(),
  blocksNewIssues: z.boolean()
})

/** Answers one request from the review app. It works wherever `Request` and `Response` exist, so tests can call it too. */
export async function handleReviewRequest(source: ReviewSource, request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url)
  const path = pathname.split("/").slice(2).map(decodeURIComponent)
  const readBody = async <T>(schema: z.ZodType<T>) => schema.parse(await request.json().catch(() => null))

  try {
    return await match([request.method, ...path])
      .with(["GET", "project"], async () => Response.json(await source.loadProject()))
      .with(["PUT", "settings"], async () => done(source.saveSettings(await readBody(settingsSchema))))
      .with(["GET", "search"], async () => Response.json(await search(source, searchParams.get("text") ?? "")))
      .with(["GET", "runs"], async () => Response.json(await source.listRuns()))
      .with(["POST", "runs"], async () => {
        const { branch } = await readBody(z.object({ branch: z.string().min(1) }))

        return Response.json(await source.startRun(branch))
      })
      .with(["GET", "runs", P.string], async ([, , id]) => jsonOrMissing(await source.loadRun(id)))
      .with(["POST", "runs", P.string, "again"], async ([, , id]) => Response.json(await source.runAgain(id)))
      .with(["POST", "runs", P.string, "review"], async ([, , id]) =>
        done(source.submitReview(id, await readBody(submissionSchema)))
      )
      .with(["PUT", "runs", P.string, "reviewer"], async ([, , id]) => {
        const { personId } = await readBody(z.object({ personId: z.string() }))

        return done(source.assignReviewer(id, personId))
      })
      .with(["POST", "runs", P.string, "comments"], async ([, , id]) =>
        done(source.addComment(id, await readBody(commentSchema)))
      )
      .with(["DELETE", "runs", P.string, "comments", P.string], ([, , id, , commentId]) =>
        done(source.resolveComment(id, commentId))
      )
      .with(["PUT", "runs", P.string, "ignored-areas"], async ([, , id]) =>
        done(source.setAreaIgnored(id, await readBody(areaSchema)))
      )
      .with(["PUT", "flaky-stories"], async () => {
        const { changeIds, isFlaky } = await readBody(
          z.object({ changeIds: z.array(z.string()), isFlaky: z.boolean() })
        )

        return done(source.setFlaky(changeIds, isFlaky))
      })
      .with(["GET", "components"], async () => Response.json(await source.listComponents()))
      .with(["GET", "components", P.string], async ([, , id]) => jsonOrMissing(await source.loadComponent(id)))
      .with(["GET", "accessibility"], async () => Response.json(await source.loadAccessibility()))
      .with(["GET", "team"], async () => Response.json(await source.listTeam()))
      .with(["POST", "invitations"], async () => {
        const { email } = await readBody(z.object({ email: z.email() }))

        return done(source.invite(email))
      })
      .with(["POST", "sign-in"], async () => {
        const { provider } = await readBody(z.object({ provider: z.enum(["github", "microsoft"]) }))

        return done(source.signIn(provider))
      })
      .with(["GET", "pictures", P.string], async ([, , id]) => sendPicture(await source.readPicture(id)))
      .otherwise(() => sendProblem(404, "There is nothing at this address."))
  } catch (error) {
    if (error instanceof NotImplementedError) {
      return Response.json({ message: error.message, feature: error.feature }, { status: 501 })
    }

    if (error instanceof z.ZodError) {
      return sendProblem(400, z.prettifyError(error))
    }

    return sendProblem(500, error instanceof Error ? error.message : String(error))
  }
}

async function done(work: Promise<void>): Promise<Response> {
  await work

  return Response.json({})
}

function jsonOrMissing(value: object | null): Response {
  return value ? Response.json(value) : sendProblem(404, "It doesn’t exist.")
}

function sendPicture(bytes: Uint8Array | null): Response {
  return bytes
    ? new Response(new Uint8Array(bytes), {
        headers: { "cache-control": "public, max-age=31536000, immutable", "content-type": "image/png" }
      })
    : sendProblem(404, "This picture isn’t on this machine.")
}

function sendProblem(status: number, message: string): Response {
  return Response.json({ message }, { status })
}
