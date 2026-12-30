import type { ObjectVersion } from "@better-apps/refracto/contracts/objectStore"
import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import { attempted } from "./attempted.ts"
import type { SavedState } from "./database/schema.ts"

/** Each further one means that someone else has changed a run at the same moment again. */
const MOST_ROUNDS = 5

/** Where the list of projects finds how one project is doing. */
export interface StateStore {
  find(): Promise<SavedState | null>
  save(state: SavedState): Promise<void>
}

/**
 * Brings the saved state in line with the project's files. It looks again after saving, because two people can review at the
 * same moment, and the one who read the files first can be the last to save. Never rejects: the files are right either way,
 * and the next one who opens the project's runs corrects the state.
 */
export async function correctState(states: StateStore, readFiles: () => Promise<SavedState>): Promise<void> {
  const result = await attempted(tryToCorrect(states, readFiles))

  if (result instanceof Error) {
    console.error("The list of projects can show an old state of this one.", result)
  }
}

/**
 * Changes with every run that comes, goes, or gets a decision. Everything in the state comes from the runs, and reading them
 * would take much longer.
 */
export async function fingerprint(runs: readonly ObjectVersion[]): Promise<string> {
  const text = JSON.stringify(runs.map(({ key, version }) => [key, version]))

  return Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).toString("base64url")
}

async function tryToCorrect(states: StateStore, readFiles: () => Promise<SavedState>): Promise<void> {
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
export function watchRuns<Store extends RunStore>(runs: Store, onChange: (id: string) => Promise<void>): Store {
  return {
    ...runs,
    async saveRun(run, slices) {
      await runs.saveRun(run, slices)
      await onChange(run.id)
    },
    async updateRun(id, change) {
      const changed = await runs.updateRun(id, change)
      await onChange(id)

      return changed
    }
  }
}
