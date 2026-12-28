import { z } from "zod"

/** The page where people check the code from their terminal. The code comes after a `#`, so it stays out of logs. */
export const TERMINAL_PAGE = "/terminal"

/** Without vowels, so no code spells a word. */
export const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ"

export const TERMINAL_CODE_LENGTH = 8

/** People type a code with or without its hyphen, and in small letters. */
export const readCode = (text: string) => text.toUpperCase().replaceAll(/[^A-Z]/g, "")

/** Such as `WDJB-MJHT`, which is easier to compare. */
export const showCode = (code: string) =>
  `${code.slice(0, TERMINAL_CODE_LENGTH / 2)}-${code.slice(TERMINAL_CODE_LENGTH / 2)}`

const LONGEST_COMPUTER_NAME = 60

/** The computer that wants to sign in. It names itself, so the name proves nothing. */
export const terminalComputerSchema = z.object({
  computer: z
    .string()
    // Signs that nobody sees could make one name look like another.
    .transform((name) => name.replaceAll(/\p{C}/gu, "").trim().slice(0, LONGEST_COMPUTER_NAME))
    .pipe(z.string().min(1)),
  system: z.enum(["windows", "macos", "linux"]).nullable()
})

export const terminalCodeSchema = z.object({ code: z.string().transform(readCode) })

export const terminalAnswerSchema = terminalCodeSchema.extend({ isApproved: z.boolean() })

export const terminalSecretSchema = z.object({ secret: z.string().min(1) })

export type TerminalComputer = z.infer<typeof terminalComputerSchema>

/** What a terminal sends to connect an account at a service, such as `github.com`. */
export const terminalConnectionSchema = terminalComputerSchema.extend({ host: z.string().min(1) })

/**
 * Where a terminal keeps its connections, because it has no cookies: `github.com=…`, with a comma between them. Only the server
 * can read them, and only from this terminal. An answer has the ones that are new.
 */
export const CONNECTIONS_HEADER = "refracto-connections"

/** The page learns from it what the code is for, even after the code has ended. */
export const CONNECT_PARAMETER = "connect"

/** What the command gets when it starts to sign in, or to connect an account. */
export interface TerminalStart {
  /** Only the command knows it, and never shows it. */
  secret: string
  /** Such as `WDJB-MJHT`. */
  code: string
  /** Where people enter the code on another device. */
  page: string
  /** The same page, with the code in it. */
  link: string
  secondsLeft: number
  /** How long to wait before asking again whether someone has answered. */
  pollSeconds: number
}

/** What the page shows next to the code. */
export interface WaitingTerminal extends TerminalComputer {
  secondsLeft: number
  /** The service where the terminal wants to connect an account, such as `github.com`. Null for a sign-in. */
  connects: string | null
}

/** How far a connection is. The page asks until the terminal has it. */
export interface TerminalConnectionState {
  state: "waiting" | "connecting" | "connected"
  /** What the connected account is called at the service. */
  account: string | null
  /** Why the last try didn't work. */
  problem: "interrupted" | "unavailable" | null
}

/** What the terminal learns once it is connected. The connection itself is in the header. */
export interface TerminalConnection {
  host: string
  /** The service's name, such as `GitHub`. */
  service: string
  account: string
}

export interface TerminalToken {
  token: string
  endsAt: string
}

/** Why a code or a secret didn't work. It is the `reason` of an error. */
export const TERMINAL_PROBLEMS = [
  "wrongCode",
  "tooManyTries",
  "expired",
  "used",
  "declined",
  "stopped",
  "otherPerson"
] as const

export type TerminalProblem = (typeof TERMINAL_PROBLEMS)[number]
