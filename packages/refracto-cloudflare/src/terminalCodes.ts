import {
  CODE_LETTERS,
  CONNECT_PARAMETER,
  showCode,
  TERMINAL_CODE_LENGTH,
  TERMINAL_PAGE,
  terminalSecretSchema,
  type TerminalComputer,
  type TerminalProblem,
  type TerminalStart
} from "@better-apps/refracto/review/terminalSignIn"
import { fingerprintWith, type Fingerprint } from "./fingerprint.ts"
import { limitedTries } from "./limitedTries.ts"
import type { D1Database } from "./organizationRecords.ts"
import { refuse } from "./sameSite.ts"
import { terminalRecords, type SignInState, type TerminalRecords } from "./terminalRecords.ts"

const CODE_LIFE_MS = 5 * 60_000
const POLL_SECONDS = 2

const WAIT_MS = 60_000
const MOST_WRONG_CODES = 5

/** Many people can share one address, and nobody gets anywhere by starting. This only keeps the database small. */
const MOST_STARTS = 30

const PROBLEMS: Readonly<Record<Exclude<TerminalProblem, "tooManyTries">, { status: number; message: string }>> = {
  wrongCode: { status: 404, message: "This code isn’t right." },
  expired: { status: 410, message: "This code has expired. Run the command again for a new one." },
  used: { status: 410, message: "This code was already used. Run the command again for a new one." },
  declined: { status: 403, message: "This was canceled in the browser. Run the command again to start over." },
  stopped: { status: 410, message: "Your terminal stopped waiting. Run the command again to start over." },
  otherPerson: { status: 403, message: "Your terminal is signed in as someone else." }
}

export interface TerminalCodesOptions {
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  address: string
  secret: string
  database: D1Database
}

/** The codes that a terminal shows, and that someone says yes to in the browser. */
export interface TerminalCodes {
  records: TerminalRecords
  fingerprint: Fingerprint
  /** Gives the terminal a code to show. With `connection`, saying yes connects an account, and only that person can do it. */
  start(request: Request, computer: TerminalComputer, connection?: { host: string; userId: string }): Promise<Response>
  /** Which terminal is asking, from the secret that only it has. */
  readTerminal(request: Request): Promise<string | null>
  /**
   * Counts every code that isn't right, for each person or address. Returns the answer of `tryCode`, or says why someone can't
   * go on.
   */
  limit(tried: Promise<string>, code: string, tryCode: (codeId: string) => Promise<Response | null>): Promise<Response>
}

export function terminalCodes({ address, secret, database }: TerminalCodesOptions): TerminalCodes {
  const records = terminalRecords(database)
  const fingerprint = fingerprintWith(secret)
  const codes = limitedTries({ database, most: MOST_WRONG_CODES, waitMs: WAIT_MS })
  const starts = limitedTries({ database, most: MOST_STARTS, waitMs: WAIT_MS })

  return {
    records,
    fingerprint,
    async start(request, computer, connection) {
      const wait = await starts.take(await fingerprint("start from address", readAddress(request)))

      if (wait !== null) {
        return refuseTries(wait)
      }

      const terminalSecret = createSecret()
      const code = createCode()

      await records.start({
        ...computer,
        ...connection,
        id: await fingerprint("terminal secret", terminalSecret),
        code: await fingerprint("terminal code", code),
        endsAt: new Date(Date.now() + CODE_LIFE_MS)
      })

      const shownCode = showCode(code)
      const page = `${address}${TERMINAL_PAGE}`
      const purpose = connection ? `?${CONNECT_PARAMETER}=${connection.host}` : ""

      return answerWith<TerminalStart>({
        secret: terminalSecret,
        code: shownCode,
        page,
        link: `${page}${purpose}#${shownCode}`,
        secondsLeft: CODE_LIFE_MS / 1000,
        pollSeconds: POLL_SECONDS
      })
    },
    async readTerminal(request) {
      const { data } = terminalSecretSchema.safeParse(await readJson(request))

      return data ? fingerprint("terminal secret", data.secret) : null
    },
    async limit(tried, code, tryCode) {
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
  }
}

/** Why a code that exists doesn't work any more. */
const toProblem = (state: SignInState) => (state === "stopped" ? "stopped" : "used")

export function refuseFor(problem: keyof typeof PROBLEMS): Response {
  const { status, message } = PROBLEMS[problem]

  return refuse(status, message, problem)
}

function refuseTries(seconds: number): Response {
  const problem: TerminalProblem = "tooManyTries"
  const answer = refuse(429, "That was too many tries. Wait a minute, then try again.", problem)
  answer.headers.set("retry-after", String(seconds))

  return answer
}

/** Cloudflare adds it, and nobody else can set it. */
export const readAddress = ({ headers }: Request) => headers.get("cf-connecting-ip") ?? "unknown"

export const readJson = (request: Request): Promise<object | null> => request.json().catch(() => null)

export const createSecret = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url")

/** Every letter is as likely as any other, so numbers that would favor the first ones are left out. */
function createCode(): string {
  const limit = 256 - (256 % CODE_LETTERS.length)
  let code = ""

  while (code.length < TERMINAL_CODE_LENGTH) {
    const [number = limit] = crypto.getRandomValues(new Uint8Array(1))
    code += number < limit ? CODE_LETTERS.charAt(number % CODE_LETTERS.length) : ""
  }

  return code
}

export const answerWith = <Answer>(answer: Answer) => Response.json(answer)
