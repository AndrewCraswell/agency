import { CommandError } from "@better-apps/refracto/commandError"
import { drawQuestion, type QuestionView } from "./screens/drawQuestion.ts"
import { askForKey } from "./terminal/askForKey.ts"
import type { Terminal } from "./terminal/terminal.ts"

/** Enter isn't one of them, because people press it without reading. */
const ANSWERS = new Map([
  ["y", true],
  ["n", false],
  ["q", false],
  ["escape", false]
])

/** Asks a person before something that nobody can undo. Fails when nobody can answer. */
export async function confirm(question: QuestionView, terminal: Terminal, json: boolean): Promise<boolean> {
  if (json || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new CommandError(`${question.title} ${question.detail} Add --yes to agree.`, { code: "confirmationNeeded" })
  }

  return askForKey(
    terminal,
    (now) => drawQuestion(question, now),
    (key) => ANSWERS.get(key) ?? null
  )
}
