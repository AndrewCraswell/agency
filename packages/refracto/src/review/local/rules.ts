import type { Violation } from "../../contracts/runRecord.ts"
import type { ProblemKind } from "../model.ts"

interface RuleWords {
  /** A few words, because it's the heading of a card. */
  title: string
  kind?: ProblemKind
  /** Only when the words for its kind don't fit. */
  affects?: string
}

const AFFECTS: Record<ProblemKind, string> = {
  contrast: "People with low vision, and anyone reading in bright light.",
  speech: "People using a screen reader. They can’t tell what it’s for.",
  size: "People with an unsteady hand, and anyone on a phone.",
  keys: "People who don’t use a mouse. Whatever is off the edge stays hidden.",
  link: "People who can’t tell the two colors apart.",
  order: "People using a keyboard. Focus moves in an order they can’t follow.",
  heading: "People who move from heading to heading. It sounds like a part is missing.",
  other: "People who use a screen reader or other assistive technology."
}

const NEVER_SHOWN = "People using a screen reader. They never learn what it shows."

/** The rules that a component breaks most often. Any other rule keeps axe's own words. */
const RULES: Readonly<Record<string, RuleWords>> = {
  "color-contrast": { title: "Text is too faint", kind: "contrast" },
  "color-contrast-enhanced": { title: "Text could be darker", kind: "contrast" },
  "target-size": { title: "Too small to tap", kind: "size" },
  "scrollable-region-focusable": { title: "Can’t scroll with a keyboard", kind: "keys" },
  "link-in-text-block": { title: "Link looks like plain text", kind: "link" },
  tabindex: { title: "Focus jumps around", kind: "order" },
  "focus-order-semantics": { title: "Focus stops on plain content", kind: "order" },
  "empty-heading": { title: "Heading is empty", kind: "heading" },
  "heading-order": { title: "Heading level is skipped", kind: "heading" },
  "page-has-heading-one": { title: "No main heading", kind: "heading" },

  "button-name": { title: "Button has no name", kind: "speech" },
  "input-button-name": { title: "Button has no name", kind: "speech" },
  "link-name": { title: "Link has no name", kind: "speech" },
  "select-name": { title: "List has no name", kind: "speech" },
  "summary-name": { title: "Summary has no name", kind: "speech" },
  "aria-command-name": { title: "Control has no name", kind: "speech" },
  "aria-dialog-name": { title: "Dialog has no name", kind: "speech" },
  "aria-input-field-name": { title: "Input has no name", kind: "speech" },
  "aria-meter-name": { title: "Meter has no name", kind: "speech" },
  "aria-progressbar-name": { title: "Progress bar has no name", kind: "speech" },
  "aria-tab-name": { title: "Tab has no name", kind: "speech" },
  "aria-toggle-field-name": { title: "Toggle has no name", kind: "speech" },
  "aria-tooltip-name": { title: "Tooltip has no name", kind: "speech" },
  "aria-treeitem-name": { title: "Tree item has no name", kind: "speech" },
  label: { title: "Input has no label", kind: "speech" },
  "image-alt": { title: "Picture has no description", kind: "speech", affects: NEVER_SHOWN },
  "input-image-alt": { title: "Image button has no name", kind: "speech" },
  "object-alt": { title: "Object has no description", kind: "speech", affects: NEVER_SHOWN },
  "role-img-alt": { title: "Drawing has no description", kind: "speech", affects: NEVER_SHOWN },
  "svg-img-alt": { title: "Icon has no description", kind: "speech", affects: NEVER_SHOWN },

  "landmark-unique": { title: "Two areas have the same name" },
  "landmark-one-main": { title: "No main area" },
  region: { title: "Content is outside every area" },
  "aria-hidden-focus": {
    title: "Focus stops on something hidden",
    affects: "People using a keyboard or a screen reader. Nothing tells them where they are."
  },
  "nested-interactive": {
    title: "Control inside another control",
    affects: "People using a screen reader. It skips the control on the inside."
  },
  "aria-allowed-attr": { title: "ARIA attribute doesn’t fit its role" },
  "aria-required-attr": { title: "ARIA attribute is missing" },
  "aria-valid-attr": { title: "ARIA attribute doesn’t exist" },
  "aria-valid-attr-value": { title: "ARIA attribute has a wrong value" },
  "aria-required-children": { title: "Role has the wrong contents" },
  "aria-required-parent": { title: "Role is outside its group" },
  "aria-roles": { title: "Role doesn’t exist" },
  "duplicate-id-aria": { title: "Two elements share an ID" },
  list: { title: "List has something else in it" },
  listitem: { title: "List item is outside a list" }
}

/** Says what is wrong in the app's own words. Axe's name for a rule can be a long sentence. */
export function describeRule({ rule, help }: Pick<Violation, "rule" | "help">): Required<RuleWords> {
  const words: RuleWords = RULES[rule] ?? { title: help }
  const kind = words.kind ?? "other"

  return { title: words.title, kind, affects: words.affects ?? AFFECTS[kind] }
}
