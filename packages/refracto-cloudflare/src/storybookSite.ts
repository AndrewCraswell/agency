import { projectObjects, type ProjectPlace } from "@better-apps/refracto/adapters/projectObjects"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { contentTypeOf } from "@better-apps/refracto/engine/contentTypes"
import { readCookie, writeCookie } from "./cookies.ts"

const PASS = "refracto-pass"

/** As long as a session in the dashboard. */
const PASS_LIFE_SECONDS = 7.5 * 60 * 60

/** The page that every Storybook starts with. It is uploaded last, so a Storybook that has it is complete. */
export const START_PAGE = "index.html"

/** The name of a run's own host: the project's ID, then the run's. */
const RUN_HOST = /^([a-z\d]{1,20})-(\d{4}-\d\d-\d\dt[\d-]+z)$/

/** An address in the Storybooks of one project: the run's ID, then the file. */
const IN_STORYBOOKS = /^\/(\d{4}-\d\d-\d\dT[\d-]+Z)\/(.*)$/

/** An address on the site that all Storybooks share: the project's ID, then an address in its Storybooks. */
const IN_PROJECT = /^\/([a-z\d]{1,20})(\/.*)$/

interface StorybookPlace {
  runId: string
  file: string
}

export function parseStorybookPath(pathname: string): StorybookPlace | null {
  const [, runId, file] = IN_STORYBOOKS.exec(pathname) ?? []

  return runId === undefined || file === undefined ? null : { runId, file }
}

/** Where the files of a run's Storybook are kept. */
export function storybookFolder(runId: string): string {
  return `storybooks/${runId}/`
}

/** Which run a pass is for. */
interface Run {
  project: string
  runId: string
}

/**
 * Browsers send a run's cookie along when the page of another run asks for its files, because their addresses are related. These
 * keep that page from running the files, showing them in a frame, or holding on to a window that it opened.
 */
const KEEPS_OTHERS_OUT = {
  "content-security-policy": "frame-ancestors 'self'",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "origin-agent-cluster": "?1"
}

export interface StorybookSiteOptions {
  /** The files of all projects. */
  objects: ObjectStore
  /**
   * Finds the project with this ID. No two organizations may have projects with the same ID, because the addresses of
   * Storybooks and the passes for them don't name the organization.
   */
  findProject(this: void, id: string): Promise<ProjectPlace | null>
  /** The dashboard's address, which signs people in. */
  dashboardUrl: string
  /**
   * The address that shows Storybooks. It has to be another one than the dashboard's. With a star, such as
   * `https://*.storybooks.example`, each run gets an address of its own.
   */
  siteUrl: string
  secret: string
}

export interface StorybookSite {
  /** Whether an address belongs to this site. */
  isAt(url: URL): boolean
  answer(request: Request): Promise<Response>
  /** What the dashboard of one project needs. It can't let anyone into the Storybooks of another project. */
  forProject(place: ProjectPlace): ProjectStorybooks
}

export interface ProjectStorybooks {
  /** Each run has an address of its own, so code in one Storybook can't read another one. */
  isolatesRuns: boolean
  /** Whether the run has a complete Storybook. */
  has(runId: string): Promise<boolean>
  /** The address of a page for someone who may see it. It lets their browser in. */
  letIn(this: void, runId: string, page: string): Promise<string>
}

/**
 * Shows the Storybook of each run. They have an address of their own, where their code can't use the reviewer's session. The
 * dashboard decides who gets in, and gives them a signed pass for one run of one project. Whoever uploads a run chooses its ID,
 * so the ID alone could also be the one of another organization's run.
 *
 * The pass keeps people out, but not code. When all runs share one address, a script in one Storybook can read every other one
 * that the same browser has a pass for. Then only let someone into Storybooks whose authors can push to the repository.
 */
export function storybookSite(options: StorybookSiteOptions): StorybookSite {
  const { objects, findProject, dashboardUrl, siteUrl, secret } = options
  const { host: siteHost } = new URL(siteUrl)
  const isolatesRuns = siteHost.startsWith("*.")
  /** What follows the run in the names of the hosts, such as `.storybooks.example`. */
  const parent = siteHost.slice(1)
  // A browser only keeps a cookie with `__Host-` if no other host set it, so another run's code can't replace it.
  const cookieName = isolatesRuns ? "__Host-refracto-storybook" : "__Secure-refracto-storybook"
  const { host: dashboardHost } = new URL(dashboardUrl)

  if (dashboardHost === siteHost || (isolatesRuns && `.${dashboardHost}`.endsWith(parent))) {
    throw new Error(
      "Storybooks need another address than the dashboard, because their code could use the reviewer's session there."
    )
  }

  const key = crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`storybook:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  )

  const describePass = ({ project, runId }: Run, endsAt: number | string) =>
    new TextEncoder().encode(`${project}/${runId}.${endsAt}`)

  async function isValid(pass: string, run: Run): Promise<boolean> {
    const [endsAt = "", signature = ""] = pass.split(".")
    const isSigned = await crypto.subtle.verify("HMAC", await key, fromHex(signature), describePass(run, endsAt))

    return isSigned && Date.now() < Number(endsAt)
  }

  const isAt = ({ host }: URL) => (isolatesRuns ? host.endsWith(parent) : host === siteHost)

  /** The names of hosts have no capital letters, and an ID has no small ones. */
  function findPlace({ host, pathname }: URL): (Run & { file: string }) | null {
    if (!isolatesRuns) {
      const [, project, path = ""] = IN_PROJECT.exec(pathname) ?? []
      const place = parseStorybookPath(path)

      return project && place ? { ...place, project } : null
    }

    const [, project, runId] = RUN_HOST.exec(host.slice(0, -parent.length)) ?? []

    return project && runId ? { project, runId: runId.toUpperCase(), file: pathname.slice(1) } : null
  }

  /** The page can be anything that someone put in a link. It comes after the whole host, so it never leads to another one. */
  function addressOf({ project, runId }: Run, page: string): URL {
    const { origin } = new URL(isolatesRuns ? siteUrl.replace("*", `${project}-${runId.toLowerCase()}`) : siteUrl)

    return new URL(isolatesRuns ? `${origin}/${page}` : `${origin}/${project}/${runId}/${page}`)
  }

  return {
    isAt,
    forProject(place) {
      const files = projectObjects(objects, place)

      return {
        isolatesRuns,
        has: (runId) => files.has(storybookFolder(runId) + START_PAGE),
        async letIn(runId, page) {
          const run = { project: place.project, runId }
          const endsAt = Date.now() + PASS_LIFE_SECONDS * 1000
          const signature = await crypto.subtle.sign("HMAC", await key, describePass(run, endsAt))
          const url = addressOf(run, page)
          url.searchParams.set(PASS, `${endsAt}.${toHex(signature)}`)

          return url.href
        }
      }
    },
    async answer(request) {
      const url = new URL(request.url)
      const place = findPlace(url)
      const pass = url.searchParams.get(PASS)

      if (!place) {
        // Stories can ask for files at the root of their site. Those are in the Storybook that asks.
        const asker = isolatesRuns ? null : findPlace(new URL(request.headers.get("referer") || request.url))

        return asker
          ? Response.redirect(addressOf(asker, `${url.pathname.slice(1)}${url.search}`).href, 302)
          : new Response("There is no Storybook at this address.", { status: 404 })
      }

      const { project, runId, file } = place

      // The pass moves to a cookie right away, so that nobody shares it with the address.
      if (pass !== null && (await isValid(pass, place))) {
        url.searchParams.delete(PASS)
        const scope = isolatesRuns ? "/" : `/${project}/${runId}/`
        const cookie = writeCookie(cookieName, pass, { seconds: PASS_LIFE_SECONDS, path: scope })

        return new Response(null, { status: 302, headers: { location: url.href, "set-cookie": cookie } })
      }

      if (!(await isValid(readCookie(request, cookieName), place))) {
        // Signing in only helps someone who opens a page, and not the pictures and scripts on it.
        if ((request.headers.get("sec-fetch-mode") ?? "navigate") !== "navigate") {
          return new Response("Open this Storybook from the dashboard again.", { status: 401 })
        }

        url.searchParams.delete(PASS)

        // It doesn't say whether there is such a project. The dashboard only tells people who may know.
        return Response.redirect(
          new URL(`/projects/${project}/storybooks/${runId}/${file}${url.search}`, dashboardUrl).href,
          302
        )
      }

      const name = file || START_PAGE
      const found = await findProject(project)
      const stored = found && (await projectObjects(objects, found).read(storybookFolder(runId) + name))

      return stored
        ? new Response(stored.bytes.slice(), {
            headers: {
              ...KEEPS_OTHERS_OUT,
              "cache-control": "private, max-age=31536000, immutable",
              "content-type": contentTypeOf(name),
              "referrer-policy": "same-origin",
              "x-content-type-options": "nosniff",
              "x-robots-tag": "noindex"
            }
          })
        : new Response("This Storybook doesn’t have that file.", { status: 404 })
    }
  }
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function fromHex(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(text.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16))
}
