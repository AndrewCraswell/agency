import {
  CODE_LETTERS,
  TERMINAL_PAGE,
  terminalAnswerSchema,
  terminalCodeSchema,
  terminalComputerSchema,
  terminalSecretSchema,
  type TerminalProblem,
  type TerminalStart,
  type TerminalToken,
  type WaitingTerminal
} from "@better-apps/refracto/review/terminalSignIn"
import { NotFoundException, type WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import { fingerprintWith } from "./fingerprint.ts"
import { limitedTries } from "./limitedTries.ts"
import { createMemory } from "./memory.ts"
import type { D1Database } from "./organizationRecords.ts"
import { nameOf } from "./personName.ts"
import { isSameSite, refuse } from "./sameSite.ts"
import { NOT_WORKING, SIGNED_OUT, type Reviewer, type Session, type SignIn } from "./signIn.ts"
import { terminalRecords } from "./terminalRecords.ts"

const TERMINAL = "/auth/terminal"
const ALL_TERMINALS = "/auth/terminals"

const CODE_LENGTH = 8
const CODE_LIFE_MS = 5 * 60_000
const POLL_SECONDS = 2

/** Then people sign in again, even when they use it every day. */
const TOKEN_LIFE_MS = 90 * 24 * 60 * 60_000

/** The start makes it easy to find a token that someone saved in a repository by mistake. */
const TOKEN_START = "refracto_"
const AUTHORIZATION = /^Bearer (refracto_[\w-]{43})$/

const WAIT_MS = 60_000
const MOST_WRONG_CODES = 5

/** Many people can share one address, and nobody gets anywhere by starting. This only keeps the database small. */
const MOST_STARTS = 30

/** Someone's name and address, which every picture would ask WorkOS for. The token itself is looked up each time. */
const PERSON_LIFE_MS = 60_000

const PROBLEMS: Readonly<Record<Exclude<TerminalProblem, "tooManyTries">, { status: number; message: string }>> = {
  wrongCode: { status: 404, message: "This code isn’t right." },
  expired: { status: 410, message: "This code has expired. Run refracto login for a new one." },
  used: { status: 410, message: "This code was already used. Run refracto login for a new one." },
  declined: { status: 403, message: "This sign-in was canceled in the browser. Run refracto login to try again." },
  stopped: { status: 410, message: "Your terminal stopped waiting. Run refracto login to try again." }
}

export interface TerminalSignInOptions {
  /** Signs people in with the browser. */
  signIn: SignIn
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  address: string
  /** Any random text with at least 32 characters. Another one signs out every terminal. */
  secret: string
  workos: Pick<WorkOS, "userManagement">
  database: D1Database
}

/**
 * Lets people sign in from a terminal. The terminal shows a code, and someone who is signed in with the browser says yes to it
 * there. Then the terminal gets a token of its own, so signing out in one place leaves the other alone. The database only has
 * fingerprints of the codes and tokens.
 *
 * A token says who someone is, and nothing else. What they may do is decided for each request, as it is for the browser.
 */
export function withTerminals({ signIn, address, secret, workos, database }: TerminalSignInOptions): SignIn {
  const records = terminalRecords(database)
  const fingerprint = fingerprintWith(secret)
  const people = createMemory<Reviewer>({ lifeMs: PERSON_LIFE_MS })

  const codes = limitedTries({ database, most: MOST_WRONG_CODES, waitMs: WAIT_MS })
  const starts = limitedTries({ database, most: MOST_STARTS, waitMs: WAIT_MS })

  async function start(request: Request): Promise<Response> {
    const { data: terminal } = terminalComputerSchema.safeParse(await readJson(request))

    if (!terminal) {
      return refuse(400, "Name the computer and its system.")
    }

    const wait = await starts.take(await fingerprint("start from address", readAddress(request)))

    if (wait !== null) {
      return refuseTries(wait)
    }

    const terminalSecret = createSecret()
    const code = createCode()

    await records.start({
      ...terminal,
      id: await fingerprint("terminal secret", terminalSecret),
      code: await fingerprint("terminal code", code),
      endsAt: new Date(Date.now() + CODE_LIFE_MS)
    })

    const shownCode = `${code.slice(0, CODE_LENGTH / 2)}-${code.slice(CODE_LENGTH / 2)}`
    const page = `${address}${TERMINAL_PAGE}`

    return answerWith<TerminalStart>({
      secret: terminalSecret,
      code: shownCode,
      page,
      link: `${page}#${shownCode}`,
      secondsLeft: CODE_LIFE_MS / 1000,
      pollSeconds: POLL_SECONDS
    })
  }

  /** The terminal asks this again and again, until someone has answered. */
  async function handOver(request: Request): Promise<Response> {
    const { data } = terminalSecretSchema.safeParse(await readJson(request))

    if (!data) {
      return refuseFor("expired")
    }

    // Each time makes a new one, and only the one that is handed over counts. So none waits anywhere for the terminal.
    const token = `${TOKEN_START}${createSecret()}`
    const endsAt = new Date(Date.now() + TOKEN_LIFE_MS)

    const state = await records.handOver(await fingerprint("terminal secret", data.secret), {
      id: await fingerprint("terminal token", token),
      endsAt
    })

    if (state === "waiting") {
      return Response.json({}, { status: 202 })
    }

    if (state !== "approved") {
      return refuseFor(state ?? "expired")
    }

    return answerWith<TerminalToken>({ token, endsAt: endsAt.toISOString() })
  }

  /** For someone who stops the command. The page can then say that nobody waits any more. */
  async function stop(request: Request): Promise<Response> {
    const { data } = terminalSecretSchema.safeParse(await readJson(request))

    if (data) {
      await records.stop(await fingerprint("terminal secret", data.secret))
    }

    return done()
  }

  /** Counts every code that isn't right. Returns the answer of `tryCode`, or says why someone can't go on. */
  async function limitCodes(
    tried: Promise<string>,
    code: string,
    tryCode: (codeId: string) => Promise<Response | null>
  ): Promise<Response> {
    const key = await tried
    const wait = await codes.take(key)

    if (wait !== null) {
      return refuseTries(wait)
    }

    const codeId = await fingerprint("terminal code", code)
    const answer = await tryCode(codeId)

    if (answer) {
      await codes.giveBack(key)

      return answer
    }

    const found = await records.findByCode(codeId)

    return refuseFor(found ? toProblem(found.state) : "wrongCode")
  }

  /** Works without a session, because the page shows the code before someone signs in. */
  async function describeCode(request: Request): Promise<Response> {
    const { data } = terminalCodeSchema.safeParse(await readJson(request))

    if (!data) {
      return refuseFor("wrongCode")
    }

    return limitCodes(fingerprint("code from address", readAddress(request)), data.code, async (codeId) => {
      const found = await records.findByCode(codeId)

      return found?.state === "waiting"
        ? answerWith<WaitingTerminal>({
            computer: found.computer,
            system: found.system,
            secondsLeft: Math.ceil((found.endsAt.getTime() - Date.now()) / 1000)
          })
        : null
    })
  }

  /** Only a session of the browser can do this. Otherwise, a stolen token could make new ones without an end. */
  async function answerCode(request: Request): Promise<Response> {
    const session = await signIn.findSession(request)

    if (!session) {
      return refuse(401, SIGNED_OUT)
    }

    if (session === "unknown") {
      return refuse(503, NOT_WORKING)
    }

    const { data } = terminalAnswerSchema.safeParse(await readJson(request))
    const { id } = session.reviewer

    const answer = data
      ? await limitCodes(fingerprint("code from person", id), data.code, async (codeId) =>
          (await records.answer(codeId, id, data.isApproved)) ? done() : null
        )
      : refuseFor("wrongCode")

    session.readCookies().forEach((cookie) => answer.headers.append("set-cookie", cookie))

    return answer
  }

  /** Takes back the token that the terminal came with. */
  async function signOut(request: Request): Promise<Response> {
    const token = readToken(request)

    if (token) {
      await records.removeTerminal(await fingerprint("terminal token", token))
    }

    return done()
  }

  /** Takes back every token of this person, for someone who has lost a computer. */
  async function signOutEverywhere(request: Request): Promise<Response> {
    const session = await findSession(request)

    if (!session) {
      return refuse(401, SIGNED_OUT)
    }

    if (session === "unknown") {
      return refuse(503, NOT_WORKING)
    }

    await records.removeTerminalsOf(session.reviewer.id)
    const answer = done()
    session.readCookies().forEach((cookie) => answer.headers.append("set-cookie", cookie))

    return answer
  }

  /** Whoever has no account at WorkOS any more is nobody here, whatever their token says. */
  async function findPerson(userId: string): Promise<Reviewer | null> {
    const known = people.read(userId)

    if (known) {
      return known
    }

    const user = await attempted(workos.userManagement.getUser(userId))

    if (user instanceof NotFoundException) {
      return null
    }

    if (user instanceof Error) {
      throw user
    }

    // An address can open a project, so it has to be theirs.
    return user.emailVerified
      ? people.keep(userId, { id: user.id, name: nameOf(user), email: user.email, accounts: new Map() })
      : null
  }

  async function openTerminal(token: string): Promise<Session | null> {
    const userId = await records.findUser(await fingerprint("terminal token", token))
    const reviewer = userId && (await findPerson(userId))

    return reviewer ? { reviewer, isFromTerminal: true, readCookies: () => [] } : null
  }

  async function findSession(request: Request): Promise<Session | "unknown" | null> {
    // With this header, cookies never count. So a wrong token can't borrow the session of the browser.
    if (!request.headers.has("authorization")) {
      return signIn.findSession(request)
    }

    const token = readToken(request)
    const session = token && (await attempted(openTerminal(token)))

    if (session instanceof Error) {
      report(session)

      return "unknown"
    }

    return session || null
  }

  /** The command sends these. JSON is something that another website can't send from someone's browser without asking first. */
  const forTerminal = (answer: (request: Request) => Promise<Response>) => (request: Request) =>
    request.headers.get("content-type") === "application/json"
      ? answer(request)
      : Promise.resolve(refuse(415, "Send JSON."))

  /** Our own page sends these, with the browser's cookies. */
  const forPage = (answer: (request: Request) => Promise<Response>) => (request: Request) =>
    isSameSite(request) ? answer(request) : Promise.resolve(refuse(403, "This request came from another website."))

  const answers = new Map<string, (request: Request) => Promise<Response>>([
    [`POST ${TERMINAL}`, forTerminal(start)],
    [`POST ${TERMINAL}/token`, forTerminal(handOver)],
    [`POST ${TERMINAL}/stop`, forTerminal(stop)],
    [`DELETE ${TERMINAL}`, signOut],
    [`POST ${TERMINAL}/code`, forPage(describeCode)],
    [`POST ${TERMINAL}/answer`, forPage(answerCode)],
    [
      `DELETE ${ALL_TERMINALS}`,
      (request) =>
        request.headers.has("authorization") ? signOutEverywhere(request) : forPage(signOutEverywhere)(request)
    ]
  ])

  return {
    ways: signIn.ways,
    start: (request) => signIn.start(request),
    async finish(request) {
      const answer = answers.get(`${request.method} ${new URL(request.url).pathname}`)

      if (!answer) {
        return signIn.finish(request)
      }

      const response = await attempted(answer(request))

      if (response instanceof Error) {
        report(response)

        return refuse(503, NOT_WORKING)
      }

      response.headers.set("cache-control", "no-store")

      return response
    },
    findSession
  }
}

const readToken = ({ headers }: Request) => AUTHORIZATION.exec(headers.get("authorization") ?? "")?.[1] ?? null

/** Cloudflare adds it, and nobody else can set it. */
const readAddress = ({ headers }: Request) => headers.get("cf-connecting-ip") ?? "unknown"

const readJson = (request: Request): Promise<object | null> => request.json().catch(() => null)

const createSecret = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url")

/** Every letter is as likely as any other, so numbers that would favor the first ones are left out. */
function createCode(): string {
  const limit = 256 - (256 % CODE_LETTERS.length)
  let code = ""

  while (code.length < CODE_LENGTH) {
    const [number = limit] = crypto.getRandomValues(new Uint8Array(1))
    code += number < limit ? CODE_LETTERS.charAt(number % CODE_LETTERS.length) : ""
  }

  return code
}

/** Why a code that exists doesn't work any more. */
const toProblem = (state: "waiting" | "approved" | "declined" | "stopped"): TerminalProblem & keyof typeof PROBLEMS =>
  state === "stopped" ? "stopped" : "used"

function refuseFor(problem: keyof typeof PROBLEMS): Response {
  const { status, message } = PROBLEMS[problem]

  return refuse(status, message, problem)
}

function refuseTries(seconds: number): Response {
  const problem: TerminalProblem = "tooManyTries"
  const answer = refuse(429, "That was too many tries. Wait a minute, then try again.", problem)
  answer.headers.set("retry-after", String(seconds))

  return answer
}

const answerWith = <Answer>(answer: Answer) => Response.json(answer)
const done = () => new Response(null, { status: 204 })

/** An error of the database repeats what it was asked. Codes and tokens only get there as fingerprints. */
const report = (error: Error) => console.error("Signing in from a terminal failed.", error)
