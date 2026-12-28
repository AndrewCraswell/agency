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

/** What the command gets when it starts to sign in. */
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
}

export interface TerminalToken {
  token: string
  endsAt: string
}

/** Why a code or a secret didn't work. It is the `reason` of an error. */
export const TERMINAL_PROBLEMS = ["wrongCode", "tooManyTries", "expired", "used", "declined", "stopped"] as const

export type TerminalProblem = (typeof TERMINAL_PROBLEMS)[number]
