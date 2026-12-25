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
const RULES = new Map(
  Object.entries({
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
  } satisfies Record<string, RuleWords>)
)

/** What is right when nothing breaks a rule, for the rules that most stories pass. Any other rule keeps axe's own words. */
const PASSED = new Map(
  Object.entries({
    "color-contrast": "Text stands out from its background",
    "color-contrast-enhanced": "Text stands out strongly from its background",
    "target-size": "Controls are easy to tap",
    "avoid-inline-spacing": "Text spacing can be changed",
    "scrollable-region-focusable": "Scrolling works with a keyboard",
    "link-in-text-block": "Links look different from text",
    tabindex: "Focus moves in the order of the page",
    "focus-order-semantics": "Focus only stops on controls",
    "aria-hidden-focus": "Focus skips hidden content",
    "nested-interactive": "Controls aren’t inside each other",

    "empty-heading": "Headings have text",
    "heading-order": "Heading levels are in order",
    "page-has-heading-one": "There is a main heading",
    "empty-table-header": "Table headers have text",
    "th-has-data-cells": "Table headers belong to cells",
    "td-headers-attr": "Table cells name their own headers",
    list: "Lists only have list items in them",
    listitem: "List items are in a list",
    "definition-list": "Description lists have the right contents",
    dlitem: "Descriptions are in a description list",

    "button-name": "Buttons have a name",
    "input-button-name": "Input buttons have a name",
    "link-name": "Links have a name",
    "select-name": "Select fields have a name",
    "summary-name": "Summaries have a name",
    "aria-command-name": "Custom buttons and links have a name",
    "aria-dialog-name": "Dialogs have a name",
    "aria-input-field-name": "Custom inputs have a name",
    "aria-meter-name": "Meters have a name",
    "aria-progressbar-name": "Progress bars have a name",
    "aria-tab-name": "Tabs have a name",
    "aria-toggle-field-name": "Custom toggles have a name",
    "aria-tooltip-name": "Tooltips have a name",
    "aria-treeitem-name": "Tree items have a name",
    "frame-title": "Frames have a name",
    label: "Inputs have a label",
    "label-title-only": "Input labels are visible",
    "form-field-multiple-labels": "Inputs have one label each",
    "autocomplete-valid": "Autocomplete values exist",
    "image-alt": "Pictures have a description",
    "image-redundant-alt": "Picture descriptions don’t repeat the text",
    "input-image-alt": "Image buttons have a name",
    "object-alt": "Objects have a description",
    "role-img-alt": "Drawings have a description",
    "svg-img-alt": "Icons have a description",

    "aria-allowed-attr": "ARIA attributes fit the element’s role",
    "aria-allowed-role": "Roles fit their elements",
    "aria-conditional-attr": "ARIA attributes fit how elements are used",
    "aria-deprecated-role": "No role is out of date",
    "aria-hidden-body": "The page isn’t hidden from screen readers",
    "aria-prohibited-attr": "No ARIA attribute is out of place",
    "aria-required-attr": "Roles have the ARIA attributes they need",
    "aria-required-children": "Roles have the right contents",
    "aria-required-parent": "Roles are inside the right group",
    "aria-roles": "Roles exist",
    "aria-valid-attr": "ARIA attributes exist",
    "aria-valid-attr-value": "ARIA attributes have valid values",
    "duplicate-id-aria": "IDs used for labels are unique",
    "presentation-role-conflict": "Decorative elements stay out of the way",

    "landmark-unique": "Page areas have different names",
    "landmark-one-main": "There is a main area",
    "landmark-banner-is-top-level": "The banner isn’t inside another area",
    "landmark-complementary-is-top-level": "Side content isn’t inside another area",
    "landmark-contentinfo-is-top-level": "The footer isn’t inside another area",
    "landmark-main-is-top-level": "The main area isn’t inside another one",
    "landmark-no-duplicate-banner": "There is only one banner",
    "landmark-no-duplicate-contentinfo": "There is only one footer",
    "landmark-no-duplicate-main": "There is only one main area",
    region: "All content is inside an area"
  } satisfies Record<string, string>)
)

/** Says what is right about a story that passes a rule. */
export function describePassedRule({ rule, help }: Pick<Violation, "rule" | "help">): string {
  return PASSED.get(rule) ?? help
}

/** Says what is wrong in the app's own words. Axe's name for a rule can be a long sentence. */
export function describeRule({ rule, help }: Pick<Violation, "rule" | "help">): Required<RuleWords> {
  const words: RuleWords = RULES.get(rule) ?? { title: help }
  const kind = words.kind ?? "other"

  return { title: words.title, kind, affects: words.affects ?? AFFECTS[kind] }
}
