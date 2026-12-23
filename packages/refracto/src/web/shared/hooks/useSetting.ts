import { usePreference } from "@buildkitgg/react-preferences"
import { DEFAULT_PREFERENCES, preferences, type Preferences } from "../state/preferences.ts"

/** Reads and changes one of this person's preferences, which stay on this device. */
export function useSetting<Key extends keyof Preferences & string>(key: Key) {
  const [value, setValue] = usePreference(preferences, key)

  return [(value ?? DEFAULT_PREFERENCES[key]) as Preferences[Key], setValue] as const
}
