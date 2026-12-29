import { confirm } from "./confirm.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { drawChange, type ChangeView } from "./screens/drawChange.ts"
import type { QuestionView } from "./screens/drawQuestion.ts"
import { STOPPED_EXIT_CODE } from "./stoppedExitCode.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import type { Terminal } from "./terminal/terminal.ts"
import { whileAsking } from "./whileAsking.ts"

export interface Changed<Answer> {
  /** What scripts read. */
  answer: Answer
  view: ChangeView
}

/** A change that nobody can undo. */
export interface FinalChange<Answer> {
  /** Null when there is nothing to ask. */
  question: QuestionView | null
  save(this: void): Promise<Changed<Answer>>
}

export interface ConfirmFlags {
  json?: boolean | undefined
  /** Someone has agreed already. */
  yes?: boolean | undefined
}

/** Changes something in the dashboard, and says what. */
export async function saveChange<Answer>(
  { json = false }: { json?: boolean | undefined },
  work: () => Promise<Changed<Answer>>
): Promise<void> {
  await saveAndSay(await readTerminal(findTextStream()), json, work)
}

/** Finds what to change, asks, and changes it. Returns the exit code. */
export async function confirmChange<Answer>(
  { json = false, yes = false }: ConfirmFlags,
  find: () => Promise<FinalChange<Answer>>
): Promise<number> {
  const output = findTextStream()
  const terminal = await readTerminal(output)
  const { question, save } = await whileAsking("Looking for it", terminal, output, find())

  if (question && !yes && !(await confirm(question, terminal, json))) {
    return STOPPED_EXIT_CODE
  }

  await saveAndSay(terminal, json, save)

  return 0
}

async function saveAndSay<Answer>(terminal: Terminal, json: boolean, work: () => Promise<Changed<Answer>>) {
  const { answer, view } = await whileAsking("Saving the change", terminal, findTextStream(), work())

  if (json) {
    printJson(answer)
  } else {
    print(drawChange(view, terminal))
  }
}
