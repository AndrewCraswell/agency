import { orderBy, uniqBy } from "es-toolkit"
import type { Branch } from "../src/review/model.ts"
import type { DemoRun } from "./fixtures.ts"

const MAIN_BRANCH = "main"

/** Nobody has started a run for it yet. */
const WITHOUT_RUN = {
  branch: "user/kat/toolbar-icons",
  title: "Swap the icons in the toolbar",
  startedAt: "2026-12-22T22:40:00.000Z"
}

/** Every branch that the demo's runs are from, and one more. */
export function listDemoBranches(runs: readonly DemoRun[]): Branch[] {
  const kat = runs.find(({ author }) => author?.id === "kat")?.author ?? null

  const branches = uniqBy([{ ...WITHOUT_RUN, author: kat }, ...runs], ({ branch }) => branch).map(
    ({ branch, title, author, startedAt }) => ({
      name: branch,
      isMain: branch === MAIN_BRANCH,
      title,
      author,
      committedAt: startedAt
    })
  )

  return orderBy(branches, ["isMain", "committedAt"], ["desc", "desc"])
}
