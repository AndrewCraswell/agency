import {
  COMMENT_CARDS,
  drawCommentCard,
  parseCommentCard,
  type CardSample
} from "@better-apps/refracto/adapters/commentCard"
import {
  COMMENT_PICTURES,
  drawCommentPicture,
  parseCommentPicture
} from "@better-apps/refracto/adapters/commentPicture"
import { gitBaselines } from "@better-apps/refracto/adapters/gitBaselines"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { isForkBranch } from "@better-apps/refracto/forkBranch"
import { handleReviewRequest } from "@better-apps/refracto/review/handleRequest"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import type { RunStorybook } from "@better-apps/refracto/review/model"
import type { Permission, ProjectAccess } from "./projectAccess.ts"
import { isSameSite, refuse } from "./sameSite.ts"
import { NOT_WORKING, SIGN_IN_PAGE, SIGN_IN_WAYS, type Reviewer, type SignIn } from "./signIn.ts"
import { findPage } from "./signInProblem.ts"
import { parseStorybookPath, type ProjectStorybooks } from "./storybookSite.ts"

/** Enough for a few weeks, and few enough for the memory and the time that a Worker has. */
const MOST_RUNS = 30

/** The images in Refracto's comments on pull requests. GitHub loads them without signing in. */
const COMMENT_IMAGES = "/comment/"

/** The app's own code. Its page for signing in needs it, too. */
const APP_CODE = "/assets/"

/** The dashboard's addresses that lead to Storybooks. */
const STORYBOOKS = "/storybooks"

const NO_RUN = "There is no run at this address."

export interface DashboardOptions {
  /** The built review app. */
  assets: { fetch(request: Request): Promise<Response> }
  /** The files of this project only, from `projectObjects`. */
  objects: ObjectStore
  signIn: SignIn
  access: ProjectAccess
  storybooks: ProjectStorybooks
  projectId: string
  /** The project's name in its Refracto config, or in its `package.json`. */
  project: string
  /** Where the repository is. */
  host: RepositoryHost
  /** Its name there, such as `ada/shop`. */
  repository: string
  /** The project's folder in the repository. */
  folder: string
}

/** Answers every request to the dashboard of one project. What it remembers is about this project alone. */
export function createDashboard(options: DashboardOptions): (request: Request) => Promise<Response> {
  const { assets, objects, signIn, access, storybooks, projectId, project, host, repository, folder } = options
  // Cloudflare keeps a Worker running between requests, so these save reading the same files again.
  const blobs = rememberStarts(imagesIn(objects))
  const runs = runsIn(objects)

  /** Where all Storybooks share one address, code in one can read the others. So a fork's Storybook doesn't open there. */
  const canOpenStorybook = (branch: string) => storybooks.isolatesRuns || !isForkBranch(branch)

  async function findStorybook({ id, branch }: Pick<RunRecord, "id" | "branch">): Promise<RunStorybook> {
    const isReady = canOpenStorybook(branch) && (await storybooks.has(id))

    return isReady ? { state: "ready", url: `${STORYBOOKS}/${id}` } : { state: "missing" }
  }

  function openSource({ name, email, token }: Reviewer) {
    if (token === null) {
      throw new Error("Reading and approving takes the reviewer's own key to the repository.")
    }

    const baselines = gitBaselines(host.files(token, repository), { folder: `${folder}/.refracto/baselines` })

    return createLocalSource({
      project,
      projectDir: folder,
      configFile: null,
      blobs,
      records: { ...baselines, ...runs },
      mostRuns: MOST_RUNS,
      // An approval goes to the branch that the run is from.
      readCheckout: async ({ branch, commit }) => ({ branch, commit }),
      me: { name, email },
      findStorybook
    })
  }

  async function openStorybook(runId: string, page: string): Promise<Response> {
    const run = (await runs.loadRun(runId)) ?? (await runs.started.load(runId))

    if (!run) {
      return new Response(NO_RUN, { status: 404 })
    }

    return canOpenStorybook(run.branch)
      ? Response.redirect(await storybooks.letIn(runId, page), 302)
      : new Response("This run comes from a fork, so you can’t open its Storybook here.", { status: 403 })
  }

  /**
   * Answers without a sign-in, because GitHub loads the images of a comment that way. Opening a picture takes its hash,
   * which is only in the repository, its pull requests, and its runs.
   */
  async function openCommentPicture(url: URL): Promise<Response> {
    const picture = parseCommentPicture(url)
    const png = picture && (await blobs.read(picture.hash))
    const drawing = png && drawCommentPicture(png, picture.areas)

    return showDrawing(drawing)
  }

  /** Also answers without a sign-in. A card only says what its address says. */
  async function openCommentCard(url: URL): Promise<Response> {
    const card = parseCommentCard(url)

    const readSample = async (name: CardSample) => {
      const sample = await assets.fetch(new Request(new URL(`${COMMENT_IMAGES}samples/${name}.png`, url)))

      return new Uint8Array(await sample.arrayBuffer())
    }

    return showDrawing(card && (await drawCommentCard(card, readSample)))
  }

  async function answerData(request: Request, reviewer: Reviewer): Promise<Response> {
    if (request.method === "GET") {
      return answerIf(await access.canOpen(reviewer), request, reviewer)
    }

    if (!isSameSite(request)) {
      return refuse(403, "This request came from another website.")
    }

    return answerIf(await access.canReview(reviewer), request, reviewer)
  }

  function answerIf(permission: Permission, request: Request, reviewer: Reviewer): Promise<Response> | Response {
    return permission.isGranted
      ? handleReviewRequest(openSource(reviewer), request)
      : refuse(permission.status, permission.message)
  }

  async function answerReviewer(request: Request, reviewer: Reviewer): Promise<Response> {
    const { pathname, search, searchParams, origin } = new URL(request.url)

    // Where the app has no page for signing in, this address only leads on.
    if (pathname === SIGN_IN_PAGE) {
      return Response.redirect(findPage(searchParams.get("page"), origin), 302)
    }

    const storybook = pathname.startsWith(STORYBOOKS) ? parseStorybookPath(pathname.slice(STORYBOOKS.length)) : null

    if (!storybook) {
      return pathname.startsWith("/api/") ? answerData(request, reviewer) : openPage(await assets.fetch(request))
    }

    const permission = await access.canOpen(reviewer)

    if (!permission.isGranted) {
      return new Response(permission.message, { status: permission.status })
    }

    return storybook.project === null || storybook.project === projectId
      ? openStorybook(storybook.runId, `${storybook.file}${search}`)
      : new Response(NO_RUN, { status: 404 })
  }

  return async (request) => {
    const url = new URL(request.url)
    const { pathname } = url

    if (pathname === SIGN_IN_WAYS) {
      return Response.json(signIn.ways)
    }

    if (pathname.startsWith("/auth/")) {
      return signIn.finish(request)
    }

    if (pathname.startsWith(COMMENT_PICTURES)) {
      return openCommentPicture(url)
    }

    if (pathname.startsWith(COMMENT_CARDS)) {
      return openCommentCard(url)
    }

    if (pathname.startsWith(COMMENT_IMAGES)) {
      return openPage(await assets.fetch(request))
    }

    if (signIn.usesApp && (pathname === SIGN_IN_PAGE || pathname.startsWith(APP_CODE))) {
      return openPage(await assets.fetch(request))
    }

    const isData = pathname.startsWith("/api/")
    const session = await signIn.findSession(request)

    if (!session) {
      return isData ? refuse(401, "You’re signed out. Reload the page to sign in.") : signIn.start(request)
    }

    if (session === "unknown") {
      // The app has nothing of the project in itself. It asks for the data next, and says why there is none.
      return isData || pathname.startsWith(STORYBOOKS)
        ? refuse(503, NOT_WORKING)
        : openPage(await assets.fetch(request))
    }

    const answer = await answerReviewer(request, session.reviewer)

    return session.renewedCookie ? renewSession(answer, session.renewedCookie) : answer
  }
}

/** An address always shows the same drawing, so GitHub can keep it. */
function showDrawing(drawing: string | null): Response {
  return drawing === null
    ? new Response("There is no picture at this address.", { status: 404 })
    : new Response(drawing, {
        headers: {
          "cache-control": "public, max-age=31536000, immutable",
          "content-security-policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
          "content-type": "image/svg+xml",
          "x-content-type-options": "nosniff"
        }
      })
}

/** Keeps another website from showing the app inside its own page, where a click could approve something. */
function openPage(page: Response): Response {
  const headers = new Headers(page.headers)
  headers.set("content-security-policy", "frame-ancestors 'none'")
  headers.set("x-content-type-options", "nosniff")

  return new Response(page.body, { status: page.status, headers })
}

/** Nobody but this person may get the cookie, so no cache may keep the answer. */
function renewSession(answer: Response, cookie: string): Response {
  const headers = new Headers(answer.headers)
  headers.set("cache-control", "no-store")
  headers.append("set-cookie", cookie)

  return new Response(answer.body, { status: answer.status, headers })
}

/** Remembers the first bytes of each image. The app needs its size on every page, and an image never changes. */
function rememberStarts(blobs: BlobStore): BlobStore {
  const starts = new Map<string, Uint8Array>()

  return {
    ...blobs,
    async read(hash, length) {
      const known = length === undefined ? undefined : starts.get(hash)
      const bytes = known ?? (await blobs.read(hash, length))

      if (bytes && length !== undefined) {
        starts.set(hash, bytes.slice(0, length))
      }

      return bytes
    }
  }
}
