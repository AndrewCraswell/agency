import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import { describeOwnProject } from "@better-apps/refracto/review/local/describeOwnProject"
import type { RunSummary } from "@better-apps/refracto/review/model"
import { attempted } from "./attempted.ts"
import type { ProjectState } from "./database/schema.ts"

/** Each further one means that someone else has changed a run at the same moment again. */
const MOST_ROUNDS = 5

/** Where the list of projects finds how one project is doing. */
export interface StateStore {
  find(): Promise<ProjectState | null>
  save(state: ProjectState): Promise<void>
}

/**
 * Brings the saved state in line with the project's files. It looks again after saving, because two people can review at the
 * same moment, and the one who read the files first can be the last to save. Never rejects: the files are right either way,
 * and the next one who opens the project's runs corrects the state.
 */
export async function correctState(states: StateStore, readFiles: () => Promise<ProjectState>): Promise<void> {
  const result = await attempted(tryToCorrect(states, readFiles))

  if (result instanceof Error) {
    console.error("The list of projects can show an old state of this one.", result)
  }
}

/**
 * Whether the state still fits the project's list of runs. Everything else in it only changes together with a run, and would
 * take much longer to read.
 */
export function fitsRuns(state: ProjectState | null, runs: readonly RunSummary[]): boolean {
  const { newestRun, waiting } = describeOwnProject({ name: "", storyCount: 0, runs, components: [] })

  return JSON.stringify([state?.newestRun, state?.waiting]) === JSON.stringify([newestRun, waiting])
}

async function tryToCorrect(states: StateStore, readFiles: () => Promise<ProjectState>): Promise<void> {
  for (let round = 0; round < MOST_ROUNDS; round += 1) {
    const [state, saved] = await Promise.all([readFiles(), states.find()])

    if (JSON.stringify(state) === JSON.stringify(saved)) {
      return
    }

    await states.save(state)
  }

  throw new Error("The runs changed too often to keep up.")
}

/** Calls `onChange` after each change to a run, before the change counts as done. */
export function watchRuns<Store extends RunStore>(runs: Store, onChange: () => Promise<void>): Store {
  return {
    ...runs,
    async saveRun(run) {
      await runs.saveRun(run)
      await onChange()
    },
    async updateRun(id, change) {
      const changed = await runs.updateRun(id, change)
      await onChange()

      return changed
    }
  }
}
