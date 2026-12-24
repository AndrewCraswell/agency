import { projectFolder } from "@better-apps/refracto/adapters/objectStorage"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { contentTypeOf } from "@better-apps/refracto/engine/contentTypes"

const PASS = "refracto-pass"
/** As long as a session in the dashboard. */
const PASS_LIFE_SECONDS = 7.5 * 60 * 60

/** The page that every Storybook starts with. It is uploaded last, so a Storybook that has it is complete. */
export const START_PAGE = "index.html"

const RUN_ID = /^\d{4}-\d\d-\d\dT[\d-]+Z$/
/** An address inside a run's Storybook: the run's ID, then the file. */
const IN_STORYBOOK = /^\/(\d{4}-\d\d-\d\dT[\d-]+Z)\/(.*)$/

interface StorybookPlace {
  runId: string
  file: string
}

export function parseStorybookPath(pathname: string): StorybookPlace | null {
  const [, runId, file] = IN_STORYBOOK.exec(pathname) ?? []

  return runId === undefined || file === undefined ? null : { runId, file }
}

/** Where the files of a run's Storybook are kept. */
export function storybookFolder(project: string, runId: string): string {
  return `${projectFolder(project)}/storybooks/${runId}/`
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
  objects: ObjectStore
  project: string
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
  /** Each run has an address of its own, so code in one Storybook can't read another one. */
  isolatesRuns: boolean
  /** Whether an address belongs to this site. */
  isAt(url: URL): boolean
  /** Whether the run has a complete Storybook. */
  has(runId: string): Promise<boolean>
  /** The address of a page for someone who may see it. It lets their browser in. */
  letIn(runId: string, page: string): Promise<string>
  answer(request: Request): Promise<Response>
}

/**
 * Shows the Storybook of each run. They have an address of their own, where their code can't use the reviewer's session. The
 * dashboard decides who gets in, and gives them a signed pass for one run.
 *
 * The pass keeps people out, but not code. When all runs share one address, a script in one Storybook can read every other one
 * that the same browser has a pass for. Then only let someone into Storybooks whose authors can push to the repository.
 */
export function storybookSite(options: StorybookSiteOptions): StorybookSite {
  const { objects, project, dashboardUrl, siteUrl, secret } = options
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
  const describePass = (runId: string, endsAt: number | string) => new TextEncoder().encode(`${runId}.${endsAt}`)

  async function isValid(pass: string, runId: string): Promise<boolean> {
    const [endsAt = "", signature = ""] = pass.split(".")
    const isSigned = await crypto.subtle.verify("HMAC", await key, fromHex(signature), describePass(runId, endsAt))

    return isSigned && Date.now() < Number(endsAt)
  }

  const isAt = ({ host }: URL) => (isolatesRuns ? host.endsWith(parent) : host === siteHost)

  /** The names of hosts have no capital letters, and an ID has no small ones. */
  function findPlace({ host, pathname }: URL): StorybookPlace | null {
    if (!isolatesRuns) {
      return parseStorybookPath(pathname)
    }

    const runId = host.slice(0, -parent.length).toUpperCase()

    return RUN_ID.test(runId) ? { runId, file: pathname.slice(1) } : null
  }

  /** The page can be anything that someone put in a link. It comes after the whole host, so it never leads to another one. */
  function addressOf(runId: string, page: string): URL {
    const { origin } = new URL(isolatesRuns ? siteUrl.replace("*", runId.toLowerCase()) : siteUrl)

    return new URL(isolatesRuns ? `${origin}/${page}` : `${origin}/${runId}/${page}`)
  }

  return {
    isolatesRuns,
    isAt,
    has: (runId) => objects.has(storybookFolder(project, runId) + START_PAGE),
    async letIn(runId, page) {
      const endsAt = Date.now() + PASS_LIFE_SECONDS * 1000
      const signature = await crypto.subtle.sign("HMAC", await key, describePass(runId, endsAt))
      const url = addressOf(runId, page)
      url.searchParams.set(PASS, `${endsAt}.${toHex(signature)}`)

      return url.href
    },
    async answer(request) {
      const url = new URL(request.url)
      const place = findPlace(url)
      const pass = url.searchParams.get(PASS)

      if (!place) {
        // Stories can ask for files at the root of their site. Those are in the Storybook that asks.
        const asker = isolatesRuns ? null : findPlace(new URL(request.headers.get("referer") || request.url))

        return asker
          ? Response.redirect(addressOf(asker.runId, `${url.pathname.slice(1)}${url.search}`).href, 302)
          : new Response("There is no Storybook at this address.", { status: 404 })
      }

      const { runId, file } = place

      // The pass moves to a cookie right away, so that nobody shares it with the address.
      if (pass !== null && (await isValid(pass, runId))) {
        url.searchParams.delete(PASS)
        const scope = isolatesRuns ? "/" : `/${runId}/`
        const cookie = `${cookieName}=${pass}; Path=${scope}; Max-Age=${PASS_LIFE_SECONDS}; HttpOnly; Secure; SameSite=Lax`

        return new Response(null, { status: 302, headers: { location: url.href, "set-cookie": cookie } })
      }

      if (!(await isValid(readCookie(request, cookieName), runId))) {
        // Signing in only helps someone who opens a page, and not the pictures and scripts on it.
        if ((request.headers.get("sec-fetch-mode") ?? "navigate") !== "navigate") {
          return new Response("Open this Storybook from the dashboard again.", { status: 401 })
        }

        url.searchParams.delete(PASS)

        return Response.redirect(new URL(`/storybooks/${runId}/${file}${url.search}`, dashboardUrl).href, 302)
      }

      const name = file || START_PAGE
      const stored = await objects.read(storybookFolder(project, runId) + name)

      return stored
        ? new Response(stored.bytes as Uint8Array<ArrayBuffer>, {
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

function readCookie({ headers }: Request, name: string): string {
  const cookies = headers.get("cookie")?.split("; ") ?? []

  return cookies.find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1) ?? ""
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function fromHex(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(text.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16))
}
