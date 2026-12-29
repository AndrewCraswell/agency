import { findTextStream, print, printJson } from "./output.ts"
import { drawChange, type ChangeView } from "./screens/drawChange.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { whileAsking } from "./whileAsking.ts"

export interface Changed<Answer> {
  /** What scripts read. */
  answer: Answer
  view: ChangeView
}

/** Changes something in the dashboard, and says what. */
export async function saveChange<Answer>(
  { json = false }: { json?: boolean | undefined },
  work: () => Promise<Changed<Answer>>
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)
  const { answer, view } = await whileAsking("Saving the change", terminal, output, work())

  if (json) {
    printJson(answer)
  } else {
    print(drawChange(view, terminal))
  }
}
