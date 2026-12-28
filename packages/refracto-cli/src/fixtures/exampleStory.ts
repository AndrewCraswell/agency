import type { StoryView } from "../screens/drawStory.ts"
import type { ExampleSteps } from "./exampleReview.ts"
import { loadExampleSteps } from "./exampleReview.ts"

export interface ExampleStories {
  changed: StoryView
  large: StoryView
  /** What changed is in two places that don't fit into one part. */
  farApart: StoryView
  new: StoryView
  removed: StoryView
  failed: StoryView
  issues: StoryView
  /** A changed picture, a failed test, and issues, with long names in many modes. */
  long: StoryView
  unchanged: StoryView
  approved: StoryView
}

const NOTHING_TO_DECIDE = { image: false, violations: false }

/** Loads one story of each kind, with its pictures. */
export async function loadExampleStoryViews(): Promise<ExampleStories> {
  const steps: ExampleSteps = await loadExampleSteps()
  const { before, after, difference, files, areas } = steps.changed

  const changed: StoryView = {
    name: "dialog--with-a-form",
    id: "dialog--with-a-form",
    file: "src/Dialog/Dialog.stories.tsx",
    age: "12 minutes ago",
    states: ["changed"],
    modes: [
      {
        mode: "light-desktop",
        isShown: true,
        states: ["changed"],
        share: 0.036,
        areas,
        sizeChanged: false,
        size: [800, 400]
      },
      {
        mode: "dark-desktop",
        isShown: false,
        states: ["changed"],
        share: 0.036,
        areas,
        sizeChanged: false,
        size: [800, 400]
      },
      {
        mode: "light-mobile",
        isShown: false,
        states: ["changed"],
        share: 0.065,
        areas: [[75, 155, 238, 37]],
        sizeChanged: false,
        size: [390, 420]
      }
    ],
    before,
    after,
    difference,
    areas,
    area: null,
    files,
    note: null,
    problems: [],
    hasPassedTest: true,
    issues: [],
    hasNewIssues: false,
    ignoredIssues: 0,
    wasChecked: true,
    toDecide: { image: true, violations: false },
    needsFix: false,
    canOpen: true,
    options: "",
    decideOptions: "",
    address: null
  }

  const large: StoryView = {
    ...changed,
    name: "booking--flights",
    id: "booking--flights",
    file: "src/Booking/Flights.stories.tsx",
    modes: [
      {
        mode: "light-desktop",
        isShown: true,
        states: ["changed"],
        share: 0.011,
        areas: steps.large.areas,
        sizeChanged: false,
        size: [772, 900]
      },
      {
        mode: "light-mobile",
        isShown: false,
        states: ["changed"],
        share: 0.014,
        areas: steps.large.areas,
        sizeChanged: false,
        size: [390, 2140]
      }
    ],
    before: steps.large.before,
    after: steps.large.after,
    difference: steps.large.difference,
    areas: steps.large.areas
  }

  const failed: StoryView = {
    ...changed,
    states: ["failed"],
    modes: changed.modes.map((mode, index) => ({
      ...mode,
      states: index === 1 ? ["unchanged"] : ["failed"],
      share: null,
      areas: [],
      size: null
    })),
    difference: null,
    areas: [],
    files: files.slice(0, 2),
    problems: [
      {
        title: "Test failed",
        message: ["expected 'Submit form?' to equal 'Success'"],
        place: "src/Dialog/Dialog.stories.tsx:42",
        facts: [{ label: "Step", value: "Submit the form" }],
        modes: ["light-desktop", "light-mobile"]
      }
    ],
    hasPassedTest: true,
    toDecide: NOTHING_TO_DECIDE,
    needsFix: true
  }

  const issues: StoryView = {
    ...changed,
    name: "button--in-a-form",
    id: "button--in-a-form",
    file: "src/Button/Button.stories.tsx",
    states: ["accessibility"],
    modes: ["light-desktop", "light-mobile"].map((mode, index) => ({
      mode,
      isShown: index === 0,
      states: ["accessibility"],
      share: null,
      areas: [],
      sizeChanged: false,
      size: null
    })),
    before: null,
    after: steps.issues.picture,
    difference: null,
    areas: [],
    files: steps.issues.files,
    issues: steps.issues.issues,
    hasNewIssues: true,
    toDecide: { image: false, violations: true }
  }

  const unchanged: StoryView = {
    ...changed,
    states: ["unchanged"],
    modes: changed.modes.map((mode) => ({ ...mode, states: ["unchanged"], share: null, areas: [], size: null })),
    before: null,
    difference: null,
    areas: [],
    files: files.filter((file) => file.endsWith("after.png")),
    toDecide: NOTHING_TO_DECIDE,
    canOpen: false
  }

  return {
    changed,
    large,
    farApart: {
      ...large,
      areas: [
        [616, 549, 95, 30],
        [40, 20, 60, 12]
      ]
    },
    new: {
      ...unchanged,
      states: ["new"],
      modes: unchanged.modes.map((mode) => ({ ...mode, states: ["new"] })),
      note: steps.new.note,
      toDecide: { image: true, violations: false },
      canOpen: true
    },
    removed: {
      ...unchanged,
      file: null,
      states: ["removed"],
      modes: unchanged.modes.map((mode) => ({ ...mode, states: ["removed"] })),
      before,
      after: null,
      files: steps.removed.files,
      note: steps.removed.note,
      hasPassedTest: false,
      wasChecked: false,
      toDecide: { image: true, violations: false },
      canOpen: true
    },
    failed,
    issues,
    long: {
      ...changed,
      name: steps.long.id,
      id: steps.long.id,
      states: ["failed", "accessibility", "changed"],
      modes: steps.long.modes.map((mode, index) => ({
        ...changed.modes[0]!,
        mode,
        isShown: index === 2,
        states: index === 0 ? ["failed"] : ["accessibility", "changed"],
        share: index === 0 ? null : 0.036
      })),
      problems: failed.problems.map((problem) => ({ ...problem, modes: steps.long.modes.slice(0, 1) })),
      issues: steps.longIssues.issues,
      hasNewIssues: true,
      toDecide: { image: true, violations: true },
      needsFix: true
    },
    unchanged,
    approved: {
      ...changed,
      states: ["approved"],
      modes: changed.modes.map((mode) => ({ ...mode, states: ["approved"] })),
      ignoredIssues: 2,
      toDecide: NOTHING_TO_DECIDE
    }
  }
}
