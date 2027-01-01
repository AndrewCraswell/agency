import { match, P } from "ts-pattern"
import { z } from "zod"
import { ChecksFileError, checksSchema } from "../checks.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { pictureType } from "../pngSize.ts"
import { ClosedRunError } from "./closedRunError.ts"
import { componentPage, issuePage, issueRows, summarizeIssues } from "./componentPages.ts"
import { NotImplementedError } from "./notImplemented.ts"
import { NotStartedError } from "./notStartedError.ts"
import { ProjectTakenError } from "./projectTaken.ts"
import { ReplacedRunError } from "./replacedRunError.ts"
import { ReviewRefusedError } from "./reviewRefused.ts"
import {
  organizationChangeSchema,
  organizationPersonChangeSchema,
  conversationChangeSchema,
  conversationSchema,
  deletedTeamSchema,
  emailSettingsSchema,
  messageChangeSchema,
  listPartSchema,
  messageSchema,
  newOrganizationSchema,
  newDomainSchema,
  newInvitationsSchema,
  newProjectSchema,
  newTeamSchema,
  personIdsSchema,
  projectChangeSchema,
  projectIdsSchema,
  readNoticesSchema,
  reviewersSchema,
  reviewSettingsChangeSchema,
  ruleSchema,
  runSearchSchema,
  storySearchSchema,
  reviewListSchema,
  submissionSchema,
  teamApprovalSchema,
  teamNameSchema,
  workflowChoiceSchema
} from "./schemas.ts"
import { SEARCH_KINDS } from "./search/kinds.ts"
import { search } from "./search/search.ts"
import { sendProblem } from "./sendProblem.ts"
import type { StreamedSource } from "./streamedSource.ts"
import { streamJson } from "./streamJson.ts"

/** Answers one request from the review app. It works wherever `Request` and `Response` exist, so tests can call it too. */
export async function handleReviewRequest(source: StreamedSource, request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url)
  const path = pathname.split("/").slice(2).map(decodeURIComponent)
  const readBody = async <T>(schema: z.ZodType<T>) => schema.parse(await request.json().catch(() => null))

  try {
    return await match([request.method, ...path])
      .with(["GET", "projects"], async () => Response.json(await source.listProjects(searchParams.get("text") ?? "")))
      .with(["GET", "projects", "teams", P.string], async ([, , , id]) =>
        jsonOrMissing(await source.loadTeamProjects(id))
      )
      .with(["POST", "projects"], async () =>
        Response.json(await source.createProject(await readBody(newProjectSchema)))
      )
      .with(["GET", "projects", P.string, "setup"], async ([, , id]) =>
        jsonOrMissing(await source.loadProjectSetup(id))
      )
      .with(["GET", "projects", P.string, "first-run"], async ([, , id]) =>
        jsonOrMissing(await source.loadFirstRun(id))
      )
      .with(["POST", "projects", P.string, "pull-request"], async ([, , id]) =>
        Response.json(await source.openSetupPullRequest(id, await readBody(workflowChoiceSchema)))
      )
      .with(["GET", "projects", P.string, "usage"], async ([, , id]) =>
        Response.json(await source.loadProjectUsage(id))
      )
      .with(["GET", "projects", P.string, "review-access"], async ([, , id]) =>
        jsonOrMissing(await source.loadAccessTo(id))
      )
      .with(["DELETE", "projects", P.string], ([, , id]) => done(source.deleteProject(id)))
      .with(["GET", "capture-service"], async () =>
        Response.json(await source.checkCaptureService(searchParams.get("address") ?? ""))
      )
      .with(["GET", "new-organization"], async () =>
        Response.json(await source.loadNewOrganizationOptions(searchParams.get("invitation")))
      )
      .with(["POST", "organizations"], async () => {
        const { name } = await readBody(newOrganizationSchema)

        return Response.json(await source.createOrganization(name))
      })
      .with(["POST", "organizations", P.string, "join"], ([, , id]) => done(source.joinOrganization(id)))
      .with(["GET", "organization"], async () => Response.json(await source.loadOrganization()))
      .with(["PATCH", "organization"], async () =>
        done(source.updateOrganization(await readBody(organizationChangeSchema)))
      )
      .with(["POST", "organization", "domains"], async () => {
        const { name } = await readBody(newDomainSchema)

        return Response.json(await source.addDomain(name))
      })
      .with(["POST", "organization", "domains", P.string, "check"], async ([, , , name]) =>
        Response.json(await source.checkDomain(name))
      )
      .with(["DELETE", "organization", "domains", P.string], ([, , , name]) => done(source.removeDomain(name)))
      .with(["GET", "organization", "projects"], async () => Response.json(await source.listOrganizationProjects()))
      .with(["GET", "organization", "people"], async () => Response.json(await source.listOrganizationPeople()))
      .with(["POST", "organization", "people"], async () =>
        done(source.invitePeople(await readBody(newInvitationsSchema)))
      )
      .with(["PATCH", "organization", "people", P.string], async ([, , , id]) =>
        done(source.changeOrganizationPerson(id, await readBody(organizationPersonChangeSchema)))
      )
      .with(["DELETE", "organization", "people", P.string], ([, , , id]) => done(source.removeOrganizationPerson(id)))
      .with(["POST", "organization", "people", P.string, "invitation"], ([, , , id]) =>
        done(source.sendInvitationAgain(id))
      )
      .with(["GET", "teams"], async () => Response.json(await source.listOrganizationTeams()))
      .with(["POST", "teams"], async () => Response.json(await source.createTeam(await readBody(newTeamSchema))))
      .with(["GET", "teams", P.string], async ([, , id]) => jsonOrMissing(await source.loadOrganizationTeam(id)))
      .with(["PATCH", "teams", P.string], async ([, , id]) => {
        const { name } = await readBody(teamNameSchema)

        return done(source.renameTeam(id, name))
      })
      .with(["DELETE", "teams", P.string], async ([, , id]) => {
        const { opensTo } = await readBody(deletedTeamSchema)

        return done(source.deleteTeam(id, opensTo))
      })
      .with(["POST", "teams", P.string, "people"], async ([, , id]) => {
        const { personIds } = await readBody(personIdsSchema)

        return done(source.addTeamPeople(id, personIds))
      })
      .with(["DELETE", "teams", P.string, "people", P.string], ([, , id, , personId]) =>
        done(source.removeTeamPerson(id, personId))
      )
      .with(["POST", "teams", P.string, "projects"], async ([, , id]) => {
        const { projectIds } = await readBody(projectIdsSchema)

        return done(source.addTeamProjects(id, projectIds))
      })
      .with(["PATCH", "teams", P.string, "projects", P.string], async ([, , id, , projectId]) => {
        const { approval } = await readBody(teamApprovalSchema)

        return done(source.setTeamApproval(id, projectId, approval))
      })
      .with(["DELETE", "teams", P.string, "projects", P.string], ([, , id, , projectId]) =>
        done(source.removeTeamProject(id, projectId))
      )
      .with(["POST", "invitations", P.string, "accept"], ([, , id]) => done(source.acceptInvitation(id)))
      .with(["GET", "new-project"], async () => Response.json(await source.loadNewProjectOptions()))
      .with(["GET", "accounts", P.string, "repositories"], async ([, , id]) =>
        Response.json(await source.listRepositories(id))
      )
      .with(["GET", "repositories", P.string, "storybooks"], async ([, , path]) =>
        Response.json(await source.findStorybooks(path))
      )
      .with(["GET", "repositories", P.string, "folders"], async ([, , path]) =>
        Response.json(await source.listFolders(path, searchParams.get("parent") ?? ""))
      )
      .with(["GET", "review-access"], async () => Response.json(await source.loadReviewAccess()))
      .with(["GET", "last-steps"], async () => Response.json(await source.loadLastSteps()))
      .with(["GET", "project"], async () => Response.json(await source.loadProject()))
      .with(["GET", "project", "details"], async () => Response.json(await source.loadProjectDetails()))
      .with(["PATCH", "project"], async () => done(source.updateProject(await readBody(projectChangeSchema))))
      .with(["GET", "checks"], async () => Response.json(await source.loadChecks()))
      .with(["POST", "checks", "pull-request"], async () =>
        Response.json(await source.openChecksPullRequest(await readBody(checksSchema)))
      )
      .with(["GET", "settings", "email"], async () => Response.json(await source.loadEmailSettings()))
      .with(["PUT", "settings", "email"], async () =>
        done(source.saveEmailSettings(await readBody(emailSettingsSchema)))
      )
      .with(["GET", "settings", "reviews"], async () => Response.json(await source.loadReviewSettings()))
      .with(["PATCH", "settings", "reviews"], async () =>
        done(source.updateReviewSettings(await readBody(reviewSettingsChangeSchema)))
      )
      .with(["POST", "settings", "reviews", "rules"], async () =>
        done(source.addReviewRule(await readBody(ruleSchema)))
      )
      .with(["PATCH", "settings", "reviews", "rules", P.string], async ([, , , , id]) =>
        done(source.updateReviewRule(id, await readBody(ruleSchema.partial())))
      )
      .with(["DELETE", "settings", "reviews", "rules", P.string], ([, , , , id]) => done(source.removeReviewRule(id)))
      .with(["GET", "search"], async () => {
        const kind = z.enum(SEARCH_KINDS).nullable().parse(searchParams.get("kind"))

        return Response.json(await search(source, { text: searchParams.get("text") ?? "", kind }))
      })
      .with(["GET", "runs"], async () =>
        searchParams.size === 0 ? Response.json(await source.listRuns()) : sendFoundRuns(source, request.url)
      )
      .with(["POST", "runs"], async () => {
        const { branch } = await readBody(z.object({ branch: z.string().min(1) }))

        return Response.json(await source.startRun(branch))
      })
      .with(["GET", "branches"], async () => Response.json(await source.findBranches(searchParams.get("text") ?? "")))
      .with(["POST", "branches", "pull-request"], async () => Response.json(await source.openStartPullRequest()))
      .with(["GET", "runs", P.string], async ([, , id]) => jsonOrMissing(await source.loadRun(id)))
      .with(["GET", "runs", P.string, "overview"], async ([, , id]) => jsonOrMissing(await source.loadRunOverview(id)))
      .with(["POST", "runs", P.string, "stories"], async ([, , id]) =>
        jsonOrMissing(await source.listRunStories(id, await readBody(reviewListSchema)))
      )
      .with(["GET", "runs", P.string, "stories"], async ([, , id]) =>
        jsonOrMissing(await source.listRunStories(id, storySearchSchema.parse(Object.fromEntries(searchParams))))
      )
      .with(["GET", "runs", P.string, "stories", P.string], async ([, , id, , storyId]) =>
        jsonOrMissing(await source.loadRunStory(id, storyId))
      )
      .with(["GET", "runs", P.string, "first-grid"], async ([, , id]) => {
        const { from, count } = listPartSchema.parse(Object.fromEntries(searchParams))
        const text = searchParams.get("text")?.trim().toLowerCase()
        const total = (await source.loadRunOverview(id))?.firstComponentCount ?? 0

        if (!text) {
          return Response.json({ total, items: (await source.listFirstComponents(id, { from, count })) ?? [] })
        }

        const items = []
        let matches = 0

        for (let start = 0; start < total; start += 200) {
          const components = await source.listFirstComponents(id, { from: start, count: 200 })

          for (const item of components ?? []) {
            if (item.name.toLowerCase().includes(text) && matches++ >= from && items.length < count) {
              items.push(item)
            }
          }
        }

        return Response.json({ total: matches, items })
      })
      .with(["GET", "runs", P.string, "first-components"], async ([, , id]) =>
        jsonOrMissing(await source.listFirstComponents(id, listPartSchema.parse(Object.fromEntries(searchParams))))
      )
      .with(["GET", "runs", P.string, "not-captured"], async ([, , id]) =>
        jsonOrMissing(await source.listNotCaptured(id, listPartSchema.parse(Object.fromEntries(searchParams))))
      )
      .with(["GET", "runs", P.string, "record"], async ([, , id]) => jsonOrMissing(await source.loadSavedRun(id)))
      .with(["POST", "runs", P.string, "again"], async ([, , id]) => Response.json(await source.runAgain(id)))
      .with(["POST", "runs", P.string, "review"], async ([, , id]) =>
        done(source.submitReview(id, await readBody(submissionSchema)))
      )
      .with(["DELETE", "runs", P.string, "review"], ([, , id]) => done(source.withdrawReview(id)))
      .with(["PUT", "runs", P.string, "reviewers"], async ([, , id]) =>
        done(source.setReviewers(id, await readBody(reviewersSchema)))
      )
      .with(["DELETE", "runs", P.string, "reviewers"], async ([, , id]) => {
        const { personIds } = await readBody(reviewersSchema.pick({ personIds: true }))

        return done(source.removeReviewers(id, personIds))
      })
      .with(["POST", "runs", P.string, "reviewers", P.string, "reminder"], ([, , id, , personId]) =>
        done(source.remindReviewer(id, personId))
      )
      .with(["GET", "runs", P.string, "conversations"], async ([, , id]) =>
        Response.json(await source.listConversations(id))
      )
      .with(["POST", "runs", P.string, "conversations"], async ([, , id]) =>
        Response.json(await source.startConversation(id, await readBody(conversationSchema)))
      )
      .with(["PATCH", "runs", P.string, "conversations", P.string], async ([, , id, , conversationId]) =>
        done(source.updateConversation(id, conversationId, await readBody(conversationChangeSchema)))
      )
      .with(["POST", "runs", P.string, "conversations", P.string, "messages"], async ([, , id, , conversationId]) =>
        done(source.addMessage(id, conversationId, await readBody(messageSchema)))
      )
      .with(
        ["PATCH", "runs", P.string, "conversations", P.string, "messages", P.string],
        async ([, , id, , conversationId, , messageId]) =>
          done(source.updateMessage(id, conversationId, messageId, await readBody(messageChangeSchema)))
      )
      .with(["PUT", "runs", P.string, "flaky-stories"], async ([, , id]) => {
        const { storyIds, isFlaky } = await readBody(z.object({ storyIds: z.array(z.string()), isFlaky: z.boolean() }))

        return done(source.setFlaky(id, storyIds, isFlaky))
      })
      .with(["GET", "component-page"], async () => {
        const query = listPartSchema.parse(Object.fromEntries(searchParams))

        return Response.json(
          await componentPage(await source.listComponents(), {
            ...query,
            show: searchParams.get("show") ?? "all",
            kind: searchParams.get("kind") ?? undefined,
            filter: searchParams.get("filter") ?? "",
            column: searchParams.get("column") ?? "",
            descending: searchParams.get("descending") === "true"
          })
        )
      })
      .with(["GET", "issue-summary"], async () =>
        Response.json(
          summarizeIssues(await source.loadAccessibility(), listPartSchema.parse(Object.fromEntries(searchParams)))
        )
      )
      .with(["GET", "issue-components"], async () => {
        const query = listPartSchema.parse(Object.fromEntries(searchParams))
        const rows = issueRows(await source.loadAccessibility())
        const mine = searchParams.get("mine") === "true" ? (await source.loadProject()).me : null

        return Response.json(
          issuePage(
            mine
              ? rows.filter(
                  ({ component: { owner } }) =>
                    owner && (owner.id === mine.id || (mine.email !== null && owner.email === mine.email))
                )
              : rows,
            {
              ...query,
              column: searchParams.get("column") ?? "issues",
              descending: searchParams.get("descending") === "true"
            }
          )
        )
      })
      .with(["GET", "components"], async () => streamJson(await source.listComponents()))
      .with(["GET", "components", P.string], async ([, , id]) => jsonOrMissing(await source.loadComponent(id)))
      .with(["GET", "accessibility"], async () => Response.json(await source.loadAccessibility()))
      .with(["GET", "notifications"], async () => Response.json(await source.listNotices(searchParams.get("after"))))
      .with(["GET", "notifications", "unread"], async () => Response.json({ count: await source.countUnreadNotices() }))
      .with(["POST", "notifications", "read"], async () => {
        const { id } = await readBody(readNoticesSchema)

        return done(source.markNoticesRead(id))
      })
      .with(["GET", "people"], async () => Response.json(await source.findPeople(searchParams.get("text") ?? "")))
      .with(["GET", "people", P.string], async ([, , id]) => jsonOrMissing(await source.loadPerson(id)))
      .with(["GET", "groups", P.string], async ([, , id]) => jsonOrMissing(await source.loadGroup(id)))
      .with(["GET", "team"], async () => Response.json(await source.listTeam()))
      .with(["GET", "approvers"], async () => Response.json(await source.listApprovers()))
      .with(["POST", "invitations"], async () => {
        const { email } = await readBody(z.object({ email: z.email() }))

        return done(source.invite(email))
      })
      .with(["GET", "pictures", P.string], async ([, , id]) => sendPicture(await source.readPicture(id)))
      .with(["GET", "previews", P.string], async ([, , id]) => {
        const preview = await source.readPreview(id)

        // Pictures from before there were small copies, and those that the browser couldn't shrink.
        return preview ? sendPicture(preview, "image/webp") : sendPicture(await source.readPicture(id))
      })
      .otherwise(() => sendProblem(404, "There is nothing at this address."))
  } catch (error) {
    if (error instanceof NotImplementedError) {
      return sendProblem(501, error.message, { feature: error.feature })
    }

    if (error instanceof ReviewRefusedError) {
      return sendProblem(403, error.message, { reason: error.reason })
    }

    if (error instanceof ProjectTakenError) {
      return sendProblem(409, error.message, { code: "projectTaken" })
    }

    if (error instanceof z.ZodError) {
      return sendProblem(400, z.prettifyError(error))
    }

    if (error instanceof DecisionRefusedError) {
      return sendProblem(422, error.message, { code: "decisionRefused" })
    }

    if (error instanceof ReplacedRunError) {
      return sendProblem(409, error.message, { code: "runReplaced" })
    }

    if (error instanceof ClosedRunError) {
      return sendProblem(409, error.message, { code: "runClosed" })
    }

    if (error instanceof ChecksFileError) {
      return sendProblem(409, error.message, { code: "settingsUnreadable" })
    }

    if (error instanceof NotStartedError) {
      return sendProblem(409, error.message, { code: "notStarted" })
    }

    return sendProblem(500, error instanceof Error ? error.message : String(error))
  }
}

/** The next page is in the `link` header, so that the answer is a list of runs either way. */
async function sendFoundRuns(source: StreamedSource, url: string): Promise<Response> {
  const { searchParams } = new URL(url)
  const search = runSearchSchema.parse({ ...Object.fromEntries(searchParams), state: searchParams.getAll("state") })
  const { state, ...rest } = search
  const { runs, next } = await source.findRuns({ ...rest, states: state.length > 0 ? state : undefined })
  const headers = new Headers()

  if (next !== null) {
    searchParams.set("before", next)
    headers.set("link", `<?${searchParams}>; rel="next"`)
  }

  return Response.json(runs, { headers })
}

async function done(work: Promise<void>): Promise<Response> {
  await work

  return Response.json({})
}

async function jsonOrMissing<Input extends object>(value: Input | null): Promise<Response> {
  return value ? streamJson(value) : sendProblem(404, "It doesn’t exist.")
}

function sendPicture(bytes: Uint8Array | null, type?: string): Response {
  return bytes
    ? new Response(new Uint8Array(bytes), {
        headers: { "cache-control": "public, max-age=31536000, immutable", "content-type": type ?? pictureType(bytes) }
      })
    : sendProblem(404, "This picture isn’t on this machine.")
}
