import type { RunDetails, Shot } from "../../../../../../review/model.ts"
import { views } from "../../../../../shared/components/ViewSwitch/views.tsx"
import { useKeys } from "../../../../../shared/hooks/useKeys.ts"
import { useOpenStory } from "../../../../../shared/hooks/useOpenStory.ts"
import type { CompareView } from "../../../../../shared/state/preferences.ts"
import type { CompareActions } from "./useCompareActions.ts"

export interface CompareKeysOptions {
  run: RunDetails
  shot: Shot
  actions: CompareActions
  onView: (view: CompareView) => void
  onToggleDetails: () => void
}

/** The keys that make reviewing quick. The shortcuts dialog lists them all. */
export function useCompareKeys({ run, shot, actions, onView, onToggleDetails }: CompareKeysOptions) {
  const { openEditor, openStorybook } = useOpenStory(run.id)

  useKeys((key, event) => {
    if (key.length === 1 && key !== " ") {
      // Otherwise a key that opens a dialog also types into it.
      event.preventDefault()
    }

    const choice = views.find((candidate) => candidate.key === key)

    const handlers = new Map(
      Object.entries({
        j: () => actions.move(1),
        k: () => actions.move(-1),
        a: () => actions.decide("approved"),
        r: () => actions.decide("rejected"),
        f: () => void actions.toggleFlaky(),
        s: () => openStorybook(shot.storyId),
        v: () => openEditor(shot.file),
        i: onToggleDetails
      } satisfies Record<string, () => void>)
    )

    if (choice) {
      onView(choice.view)
    } else {
      handlers.get(key)?.()
    }
  })
}
