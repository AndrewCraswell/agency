import { canRecordFailure } from "@better-apps/refracto/engine/decisions"
import { hasKnownFailure } from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import { partition } from "es-toolkit"
import { loadLatestRun, saveSelected, selectResults, type DecisionFlags } from "./decide.ts"
import { loadProjectConfig } from "./openProject.ts"
import { describeFailures, print, printJson, printList } from "./output.ts"

/** Lists the stories that fail in the newest run, and already did on main. */
export async function listFailures({ json = false }: { json?: boolean }): Promise<void> {
  const { results } = await loadLatestRun(await loadProjectConfig())
  const known = results.filter(hasKnownFailure)

  if (json) {
    printJson({
      failures: known.flatMap(({ key, outcome }) =>
        outcome.status === "failed" ? [{ story: key, message: outcome.message }] : []
      )
    })
  } else if (known.length === 0) {
    print("No story in the newest run was already failing on main.")
  } else {
    printList("Already failing on main", describeFailures(known))
  }
}

/** Makes the baselines say how these stories fail now, and which ones no longer do. */
export async function recordFailures(names: readonly string[], flags: DecisionFlags): Promise<void> {
  const selection = await selectResults(names, flags)

  const [failed, fixed] = partition(
    selection.selected.filter(canRecordFailure),
    ({ outcome }) => outcome.status === "failed"
  )

  await saveSelected(
    selection,
    [...failed, ...fixed].map(({ key }) => ({ key, part: "failure", decision: "accepted" }))
  )
  print(`Recorded ${plural(failed.length, "failure")}.`)

  if (fixed.length > 0) {
    print(
      `${plural(fixed.length, "story no longer fails", "stories no longer fail")}, so the list doesn't have them now.`
    )
  }

  if (failed.length + fixed.length > 0) {
    print("Commit the baselines, so that other branches get the same list.")
  }

  if (flags.json) {
    printJson({ recorded: failed.map(({ key }) => key), fixed: fixed.map(({ key }) => key) })
  }
}
