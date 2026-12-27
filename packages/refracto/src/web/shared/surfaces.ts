import { tokens } from "@fluentui/react-components"

/** Makes a color partly see-through, so it works on any surface in either theme. */
export function fade(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`
}

/** The page behind the app's white sheet. */
export const CANVAS = [
  `radial-gradient(55% 75% at 0% 0%, ${fade(tokens.colorPaletteBlueBackground2, 62)}, transparent 72%)`,
  `radial-gradient(48% 70% at 100% 0%, ${fade(tokens.colorPaletteLavenderBackground2, 70)}, transparent 74%)`,
  `radial-gradient(60% 60% at 100% 100%, ${fade(tokens.colorPaletteMagentaBackground2, 34)}, transparent 72%)`,
  `radial-gradient(50% 50% at 0% 100%, ${fade(tokens.colorPaletteTealBackground2, 26)}, transparent 70%)`,
  tokens.colorNeutralBackground2
].join(", ")

/** The dotted table that pictures lie on while someone compares them. */
export const LIGHT_TABLE = [
  `radial-gradient(circle, ${fade(tokens.colorNeutralForeground3, 26)} .9px, transparent 1.1px) 0 0 / 20px 20px`,
  `linear-gradient(${fade(tokens.colorPaletteBlueBackground2, 14)}, ${fade(tokens.colorPaletteLavenderBackground2, 14)})`,
  tokens.colorNeutralBackground2
].join(", ")

/** The one strong color in the app. It marks what to do first. */
export const BEAM = "linear-gradient(105deg, #0a4a82 0%, #0f6cbd 38%, #4f52b2 72%, #7a3f9e 100%)"

/** The line around everything that changed. */
export const CHANGE_COLOR = tokens.colorPaletteMagentaBorderActive

/** The stripes over what a comparison leaves out. They lie on pictures of any color, so they don't follow the app's theme. */
export const IGNORED_COLOR = "rgb(196, 43, 28)"

type Tint = readonly [from: string, to: string]

const TINTS: readonly Tint[] = [
  [tokens.colorPaletteBlueBackground2, tokens.colorPaletteLavenderBackground2],
  [tokens.colorPaletteTealBackground2, tokens.colorPaletteBlueBackground2],
  [tokens.colorPaletteLavenderBackground2, tokens.colorPaletteBlueBackground2],
  [tokens.colorPaletteLilacBackground2, tokens.colorPaletteMagentaBackground2],
  [tokens.colorPalettePeachBackground2, tokens.colorPaletteMagentaBackground2],
  [tokens.colorPaletteSeafoamBackground2, tokens.colorPaletteTealBackground2]
]

const COMMON_KINDS = ["actions", "inputs", "navigation", "overlays", "feedback", "data display"]

/** Each kind of component has its own color, the same everywhere it appears. */
export function tintOf(kind: string): string {
  const name = kind.toLowerCase()
  const known = COMMON_KINDS.indexOf(name)

  const position =
    known === -1 ? Array.from(name).reduce((sum, letter) => sum + (letter.codePointAt(0) ?? 0), 0) : known

  return blend(TINTS[position % TINTS.length] ?? TINTS[0]!)
}

/** Neighbors differ, also when some teams are left out. */
const TEAM_TINTS: readonly Tint[] = [
  [tokens.colorPaletteBlueBackground2, tokens.colorPaletteLavenderBackground2],
  [tokens.colorPaletteLavenderBackground2, tokens.colorPaletteSeafoamBackground2],
  [tokens.colorPaletteLilacBackground2, tokens.colorPaletteMagentaBackground2],
  [tokens.colorPaletteSeafoamBackground2, tokens.colorPaletteTealBackground2],
  [tokens.colorPaletteTealBackground2, tokens.colorPaletteBlueBackground2],
  [tokens.colorPalettePeachBackground2, tokens.colorPaletteMagentaBackground2]
]

/** Each team has its own color, the same everywhere it appears. With more teams than colors, they repeat. */
export function teamTint(position: number): string {
  return blend(TEAM_TINTS[position % TEAM_TINTS.length] ?? TEAM_TINTS[0]!)
}

function blend([from, to]: Tint): string {
  return `linear-gradient(135deg, ${fade(from, 46)}, ${fade(to, 34)}), ${tokens.colorNeutralBackground1}`
}

/** For anything that isn't about one kind of component. */
export const PLAIN_TINT = tintOf("actions")
