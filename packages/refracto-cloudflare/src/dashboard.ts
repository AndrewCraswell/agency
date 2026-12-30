import {
  COMMENT_CARDS,
  drawCardButton,
  drawCommentCard,
  parseCardButton,
  parseCommentCard,
  type CardSample
} from "@better-apps/refracto/adapters/commentCard"
import { COMMENT_PICTURES } from "@better-apps/refracto/adapters/commentPicture"
import { TERMINAL_PAGE } from "@better-apps/refracto/review/terminalSignIn"
import { attempted } from "./attempted.ts"
import type { NewOrganizations } from "./newOrganizations.ts"
import type { NewProjects } from "./newProjects.ts"
import type { Notices } from "./notices.ts"
import type { OrganizationPages } from "./organizationPages.ts"
import { NO_PROJECT, NOT_ANSWERING } from "./projectAccess.ts"
import type { ProjectDetailsPages } from "./projectDetails.ts"
import type { DoLater, Look, ProjectLists, RunCheck } from "./projectLists.ts"
import { STORYBOOKS, type ProjectPages } from "./projectPages.ts"
import type { ProjectSetups } from "./projectSetups.ts"
import { isSameSite, refuse } from "./sameSite.ts"
import {
  NOT_WORKING,
  SIGN_IN_PAGE,
  SIGN_IN_WAYS,
  SIGNED_OUT,
  type Reviewer,
  type Session,
  type SessionHeader,
  type SignIn
} from "./signIn.ts"
import { timed, withTimings } from "./timings.ts"

/** The images in Refracto's comments on pull requests. GitHub loads them without signing in. */
const COMMENT_IMAGES = "/comment/"

/** The app's own code. Its page for signing in needs it, too. */
const APP_CODE = "/assets/"

const DATA = "/api/"

/** The lists of someone's projects, which belong to no single project. */
const PROJECT_LISTS = /^\/api\/projects(?:\/teams\/([\w-]+))?$/

/** What someone may do in a project that isn't the open one. */
const ACCESS = /^\/api\/projects\/([a-z\d]{1,20})\/review-access$/

const PROJECTS_PAGE = "/projects"

const NO_TEAM = "There is no such team, or none of its projects is open to you."

/** What the server answers for one project. The app shows every other page of it. */
const IN_PROJECT = /^\/projects\/([a-z\d]{1,20})(\/(?:api|comment|storybooks)\/.*)$/

export interface DashboardOptions {
  /** The built review app. */
  assets: { fetch(request: Request): Promise<Response> }
  signIn: SignIn
  /**
   * Finds a project by its ID. Without an ID, it's the one project from before addresses had them, because links to it are
   * in pull requests.
   */
  findProject(this: void, id: string | null): Promise<ProjectPages | null>
  /** Only a dashboard with several projects has this. Otherwise, the one project answers for itself. */
  lists?: ProjectLists
  /** Only a dashboard with several projects can get another one. */
  newProjects?: NewProjects
  setups?: ProjectSetups
  /** Only a dashboard with several projects keeps their names, and who can open them. */
  details?: ProjectDetailsPages
  /** Only a dashboard for several organizations can get another one. */
  organizations?: NewOrganizations
  /** Only there, a project's organization has people to show and invite. */
  organization?: OrganizationPages
  /** Without this, nobody gets notifications. */
  notices?: Pick<Notices, "answer"> | undefined
}

/** The same, with everything that a project has to know about who is looking. */
interface ProjectLook extends Look {
  person: Reviewer
}

/** Answers every request to the dashboard. Who someone is comes first, then the project, then what they may do there. */
export function createDashboard(options: DashboardOptions) {
  const { assets, signIn, findProject, lists, newProjects, setups, details, organizations, organization, notices } =
    options

  async function tryToFind(projectId: string | null): Promise<ProjectPages | "unknown" | null> {
    const project = await attempted(timed("project", () => findProject(projectId)))

    if (project instanceof Error) {
      console.error("Nobody could tell which project this is.", project)

      return "unknown"
    }

    return project
  }

  /** Answers without a sign-in, because GitHub loads the images of a comment that way. */
  async function openCommentPicture(projectId: string | null, url: URL): Promise<Response> {
    const project = await tryToFind(projectId)

    if (project === "unknown") {
      return new Response(NOT_ANSWERING, { status: 503 })
    }

    const drawing = project && (await project.drawCommentPicture(url))

    return showDrawing(drawing)
  }

  /** Also answers without a sign-in. A card only says what its address says. */
  async function openCommentCard(url: URL): Promise<Response> {
    const button = parseCardButton(url)

    if (button) {
      return showDrawing(drawCardButton(button))
    }

    const card = parseCommentCard(url)

    const readSample = async (name: CardSample) => {
      const sample = await assets.fetch(new Request(new URL(`${COMMENT_IMAGES}samples/${name}.png`, url)))

      return new Uint8Array(await sample.arrayBuffer())
    }

    return showDrawing(card && (await drawCommentCard(card, readSample)))
  }

  /** A project that someone can't open and one that doesn't exist look the same. */
  async function answerProject({ person, openId, doLater }: ProjectLook, request: Request): Promise<Response> {
    const { pathname } = new URL(request.url)
    const project = await tryToFind(openId)

    if (project === "unknown") {
      return turnAway(pathname, 503, NOT_ANSWERING)
    }

    return project ? project.answer(request, person, doLater) : turnAway(pathname, 404, NO_PROJECT)
  }

  /** Returns null for every other address. */
  async function answerList(look: Look, request: Request): Promise<Response | null> {
    const { pathname, searchParams } = new URL(request.url)
    const [isList, teamId] = PROJECT_LISTS.exec(pathname) ?? []

    if (!lists || !isList || request.method !== "GET") {
      return null
    }

    const path = searchParams.get("repository")
    const repository = path === null ? null : { host: searchParams.get("host"), path }
    const check = readCheck(searchParams.get("check"))
    const filter = { text: searchParams.get("text") ?? "", repository, check }
    const read = async () => (teamId ? lists.loadTeam(look, teamId, check) : lists.list(look, filter))

    const answer = await attempted(read())

    if (answer instanceof Error) {
      console.error("Nobody could tell which projects there are.", answer)

      return refuse(503, NOT_ANSWERING)
    }

    return answer ? Response.json(answer) : refuse(404, NO_TEAM)
  }

  /** Everything that isn't a page. What belongs to no open project comes first. */
  async function answerData(look: ProjectLook, request: Request, session: Session): Promise<Response> {
    const { reviewer, terminalId } = session

    if (request.method !== "GET" && !terminalId && !isSameSite(request)) {
      return refuse(403, "This request came from another website.")
    }

    const [, asked] = ACCESS.exec(new URL(request.url).pathname) ?? []

    if (asked && request.method === "GET") {
      return answerProject(
        { ...look, openId: asked },
        new Request(new URL(`${DATA}review-access`, request.url), request)
      )
    }

    const answerInProject = async (openId: string) =>
      (await details?.answer(request, reviewer, openId)) ?? organization?.answer(request, reviewer, openId) ?? null

    return (
      (await answerList(look, request)) ??
      (await newProjects?.answer(request, reviewer, look.openId)) ??
      (await setups?.answer(request, reviewer, look.doLater)) ??
      (await organizations?.answer(request, reviewer)) ??
      (await notices?.answer(request, look)) ??
      (look.openId === null ? null : await answerInProject(look.openId)) ??
      (await answerProject(look, request))
    )
  }

  async function showPage(request: Request, reviewer: Reviewer): Promise<Response> {
    const url = new URL(request.url)
    const { pathname, origin } = url
    const next = await organizations?.findPage(url, reviewer)

    if (next) {
      return new Response(null, { status: 302, headers: { location: `${origin}${next}` } })
    }

    // The app starts with the runs, and those belong to a project that nobody has chosen yet.
    return lists && pathname === "/"
      ? Response.redirect(`${origin}${PROJECTS_PAGE}`, 302)
      : openPage(await assets.fetch(request))
  }

  async function answer(request: Request, doLater: DoLater): Promise<Response> {
    const url = new URL(request.url)
    const [, projectId = null, path = url.pathname] = IN_PROJECT.exec(url.pathname) ?? []
    const inProject = new URL(url)
    inProject.pathname = path

    if (path === SIGN_IN_WAYS) {
      return Response.json(signIn.ways)
    }

    if (path.startsWith("/auth/")) {
      return signIn.finish(request)
    }

    if (path.startsWith(COMMENT_PICTURES)) {
      return openCommentPicture(projectId, inProject)
    }

    if (path.startsWith(COMMENT_CARDS)) {
      return openCommentCard(inProject)
    }

    const isForSigningIn = path === SIGN_IN_PAGE || path === TERMINAL_PAGE || path.startsWith(APP_CODE)

    if (path.startsWith(COMMENT_IMAGES) || isForSigningIn) {
      return openPage(await assets.fetch(new Request(inProject, request)))
    }

    const isData = path.startsWith(DATA)
    const isPage = !isData && !path.startsWith(STORYBOOKS)
    const session = await timed("session", () => signIn.findSession(request))

    if (!session) {
      return isData ? refuse(401, SIGNED_OUT) : signIn.start(request)
    }

    if (session === "unknown") {
      // The app has nothing of the project in itself. It asks for the data next, and says why there is none.
      return isPage ? openPage(await assets.fetch(request)) : turnAway(path, 503, NOT_WORKING)
    }

    const { reviewer } = session
    const data = new Request(inProject, request)

    const found = isPage
      ? await showPage(request, reviewer)
      : await answerData({ person: reviewer, openId: projectId, doLater }, data, session)

    const renewed = session.readHeaders()

    return renewed.length > 0 ? renewSession(found, renewed) : found
  }

  /** Without `doLater`, work after the answer goes on by itself, as it does on a computer that stays on. */
  return (request: Request, doLater: DoLater = () => undefined): Promise<Response> =>
    withTimings(() => answer(request, doLater))
}

/** An address always shows the same drawing, so GitHub can keep it. */
const readCheck = (asked: string | null): RunCheck => (asked === "before" || asked === "never" ? asked : "after")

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

/** The app reads its messages from the data. A Storybook opens in a tab, where people read the message themselves. */
function turnAway(path: string, status: number, message: string): Response {
  return path.startsWith(STORYBOOKS) ? new Response(message, { status }) : refuse(status, message)
}

/** Keeps another website from showing the app inside its own page, where a click could approve something. */
function openPage(page: Response): Response {
  const headers = new Headers(page.headers)
  headers.set("content-security-policy", "frame-ancestors 'none'")
  headers.set("x-content-type-options", "nosniff")

  return new Response(page.body, { status: page.status, headers })
}

/** Nobody but this person may get these, so no cache may keep the answer. */
function renewSession(answer: Response, renewed: readonly SessionHeader[]): Response {
  const headers = new Headers(answer.headers)
  headers.set("cache-control", "no-store")
  renewed.forEach(([name, value]) => headers.append(name, value))

  return new Response(answer.body, { status: answer.status, headers })
}
