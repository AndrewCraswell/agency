import {
  COMMENT_PICTURES,
  drawCommentPicture,
  parseCommentPicture
} from "@better-apps/refracto/adapters/commentPicture"
import { githubBaselines, isForkBranch } from "@better-apps/refracto/adapters/githubBaselines"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { handleReviewRequest } from "@better-apps/refracto/review/handleRequest"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import type { RunStorybook } from "@better-apps/refracto/review/model"
import { parseStorybookPath, type StorybookSite } from "./storybookSite.ts"

/** Enough for a few weeks, and few enough for the memory and the time that a Worker has. */
const MOST_RUNS = 30
const ACCESS_LIFE_MS = 5 * 60_000
/** The images in Refracto's comments on pull requests. GitHub loads them without signing in. */
const COMMENT_IMAGES = "/comment/"
/** The dashboard's addresses that lead to Storybooks. */
const STORYBOOKS = "/storybooks"
const GITHUB_IS_SILENT = "GitHub isn’t answering right now. Try again in a minute."

/** Someone who signed in with GitHub. */
export interface Reviewer {
  name: string
  email: string
  /** GitHub's token for this person. */
  token: string
}

export interface SignIn {
  /** Sends someone to GitHub. They come back to the page that they asked for. */
  start(request: Request): Promise<Response>
  /** Answers the addresses under `/auth/`, where GitHub sends people back to. */
  finish(request: Request): Promise<Response>
  findReviewer(request: Request): Promise<Reviewer | null>
}

export interface DashboardOptions {
  /** The built review app. */
  assets: { fetch(request: Request): Promise<Response> }
  objects: ObjectStore
  signIn: SignIn
  storybooks: Pick<StorybookSite, "has" | "isolatesRuns" | "letIn">
  project: string
  /** The owner and the name on GitHub, such as `ada/shop`. */
  repository: string
  /** The project's folder in the repository. */
  folder: string
  githubUrl?: string
}

interface Access {
  canRead: boolean
  canReview: boolean
}

/**
 * Answers every request to the hosted dashboard. Whoever can see the repository on GitHub can open it, and whoever can push
 * to the repository can review.
 */
export function createDashboard(options: DashboardOptions): (request: Request) => Promise<Response> {
  const { assets, objects, signIn, storybooks, project, repository, folder } = options
  const { githubUrl = "https://api.github.com" } = options
  // Cloudflare keeps a Worker running between requests, so these save reading the same files again.
  const blobs = rememberStarts(imagesIn(objects))
  const runs = runsIn(objects, project)
  const known = new Map<string, { access: Access; checkedAt: number }>()
  const noAccess = `You can’t see ${repository} on GitHub, so you can’t open its reviews.`

  /** Returns `null` when GitHub doesn't say what this person may do. */
  async function readAccess({ token }: Reviewer): Promise<Access | null> {
    const response = await fetch(`${githubUrl}/repos/${repository}`, {
      headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "user-agent": "refracto" }
    })

    if (response.status === 429 || response.status >= 500) {
      return null
    }

    const body = (await response.json().catch(() => null)) as { permissions?: { push?: boolean } } | null
    const access = { canRead: response.ok, canReview: response.ok && body?.permissions?.push === true }
    known.set(token, { access, checkedAt: Date.now() })

    return access
  }

  function readKnownAccess(reviewer: Reviewer): Promise<Access | null> | Access {
    const earlier = known.get(reviewer.token)

    return earlier && Date.now() - earlier.checkedAt < ACCESS_LIFE_MS ? earlier.access : readAccess(reviewer)
  }

  /** Where all Storybooks share one address, code in one can read the others. So a fork's Storybook doesn't open there. */
  const canOpenStorybook = (branch: string) => storybooks.isolatesRuns || !isForkBranch(branch)

  async function findStorybook({ id, branch }: Pick<RunRecord, "id" | "branch">): Promise<RunStorybook> {
    const isReady = canOpenStorybook(branch) && (await storybooks.has(id))

    return isReady ? { state: "ready", url: `${STORYBOOKS}/${id}` } : { state: "missing" }
  }

  function openSource({ name, email, token }: Reviewer) {
    const baselines = githubBaselines({
      repository,
      folder: `${folder}/.refracto/baselines`,
      readToken: async () => token,
      apiUrl: githubUrl
    })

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
      return new Response("There is no run at this address.", { status: 404 })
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

    return drawing
      ? new Response(drawing, {
          headers: {
            "cache-control": "public, max-age=31536000, immutable",
            "content-security-policy": "default-src 'none'; img-src data:",
            "content-type": "image/svg+xml",
            "x-content-type-options": "nosniff"
          }
        })
      : new Response("There is no picture at this address.", { status: 404 })
  }

  async function answerData(request: Request, reviewer: Reviewer): Promise<Response> {
    if (request.method === "GET") {
      const access = await readKnownAccess(reviewer)

      if (!access) {
        return refuse(503, GITHUB_IS_SILENT)
      }

      return access.canRead ? handleReviewRequest(openSource(reviewer), request) : refuse(403, noAccess)
    }

    if (!isSameSite(request)) {
      return refuse(403, "This request came from another website.")
    }

    // Someone who just lost their access can't review any more.
    const access = await readAccess(reviewer)

    if (!access) {
      return refuse(503, GITHUB_IS_SILENT)
    }

    return access.canReview
      ? handleReviewRequest(openSource(reviewer), request)
      : refuse(403, `Only people who can push to ${repository} can review its changes.`)
  }

  return async (request) => {
    const url = new URL(request.url)
    const { pathname, search } = url

    if (pathname.startsWith("/auth/")) {
      return signIn.finish(request)
    }

    if (pathname.startsWith(COMMENT_PICTURES)) {
      return openCommentPicture(url)
    }

    if (pathname.startsWith(COMMENT_IMAGES)) {
      return openPage(await assets.fetch(request))
    }

    const isData = pathname.startsWith("/api/")
    const storybook = pathname.startsWith(STORYBOOKS) ? parseStorybookPath(pathname.slice(STORYBOOKS.length)) : null
    const reviewer = await signIn.findReviewer(request)

    if (!reviewer) {
      return isData ? refuse(401, "You’re signed out. Reload the page to sign in.") : signIn.start(request)
    }

    if (storybook) {
      const access = await readKnownAccess(reviewer)

      if (!access) {
        return new Response(GITHUB_IS_SILENT, { status: 503 })
      }

      return access.canRead
        ? openStorybook(storybook.runId, `${storybook.file}${search}`)
        : new Response(noAccess, { status: 403 })
    }

    return isData ? answerData(request, reviewer) : openPage(await assets.fetch(request))
  }
}

/** Keeps another website from showing the app inside its own page, where a click could approve something. */
function openPage(page: Response): Response {
  const headers = new Headers(page.headers)
  headers.set("content-security-policy", "frame-ancestors 'none'")
  headers.set("x-content-type-options", "nosniff")

  return new Response(page.body, { status: page.status, headers })
}

/** Browsers send another site's address with its requests, and don't let it send JSON without asking first. */
function isSameSite({ headers, url }: Request): boolean {
  return headers.get("origin") === new URL(url).origin && headers.get("content-type") === "application/json"
}

function refuse(status: number, message: string): Response {
  return Response.json({ message }, { status })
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
