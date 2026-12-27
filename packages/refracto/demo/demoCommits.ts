import { range } from "es-toolkit"
import type { RunSummary } from "../src/review/model.ts"
import type { DemoRun } from "./fixtures.ts"

/** A pull request has its own title, and each of its commits says what changed since the one before. */
const COMMITS = new Map<string, Partial<RunSummary["commit"]>>([
  ["1043", { title: "Use the darker gray for body text" }],
  ["1042", { id: "a41f9c2e07b35d8614fa92c0d3be5718460f2a9d", title: "Round the corners of buttons" }],
  ["1041", { title: "Return focus to the button that opened a menu" }]
])

const PART_COUNT = 5

/** The largest prime number with eight hexadecimal digits. */
const PRIME = 4_294_967_291

export function describeDemoCommit({ id, title }: Pick<DemoRun, "id" | "title">): RunSummary["commit"] {
  return { id: createCommitId(id), title, ...COMMITS.get(id) }
}

/** Always the same 40 letters and digits for a run. */
function createCommitId(runId: string): string {
  return range(PART_COUNT)
    .map((part) => {
      const seed = Array.from(`${part}${runId}`).reduce(
        (total, letter) => ((total + (letter.codePointAt(0) ?? 0)) * 1_000_003) % PRIME,
        1
      )

      return seed.toString(16).padStart(8, "0")
    })
    .join("")
}
