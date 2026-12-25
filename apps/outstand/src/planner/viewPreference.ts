import { createPreferences } from "@buildkitgg/react-preferences"

export const prefs = createPreferences<{ view: string }>({
  storage: "localStorage",
  key: "outstand:planner",
  defaults: { view: "Week" }
})
