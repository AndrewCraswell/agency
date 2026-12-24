import { createPreferences } from "@buildkitgg/react-preferences"

export type CompareView = "blink" | "difference" | "overlay" | "side" | "slider"

export type Editor = "VS Code" | "VS Code Insiders" | "VS Code for the web"

export interface Preferences {
  theme: "dark" | "light"
  compareView: CompareView
  /** Go to the next change after a decision. */
  advances: boolean
  outlinesChanges: boolean
  editor: Editor
  /** Where the project is on this computer. Null means the folder that the review server runs in. */
  folder: string | null
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "light",
  compareView: "side",
  advances: true,
  outlinesChanges: false,
  editor: "VS Code",
  folder: null
}

export const preferences = createPreferences<Preferences>({
  defaults: DEFAULT_PREFERENCES,
  storage: "localStorage",
  key: "refracto-preferences"
})
