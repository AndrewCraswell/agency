import { views } from "../components/ViewSwitch/views.tsx"
import { DEFAULT_PREFERENCES } from "../state/preferences.ts"
import { useSetting } from "./useSetting.ts"

/** The view that changes open in. A view that this person saved and that no longer exists counts as the default. */
export function useCompareView() {
  const [saved, setView] = useSetting("compareView")
  const view = views.some((choice) => choice.view === saved) ? saved : DEFAULT_PREFERENCES.compareView

  return [view, setView] as const
}
