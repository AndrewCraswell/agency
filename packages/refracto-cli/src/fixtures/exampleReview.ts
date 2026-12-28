import { IGNORE_REASONS } from "@better-apps/refracto/review/ignoreReasons"
import type { IssuesStep, MatchingStep, PictureStep, ReviewView } from "../screens/drawReview.ts"
import dialogAfter from "./pictures/review/dialog-after.png?url"
import dialogBefore from "./pictures/review/dialog-before.png?url"
import dialogDifference from "./pictures/review/dialog-difference.png?url"
import form from "./pictures/review/form.png?url"
import pageAfter from "./pictures/review/page-after.png?url"
import pageBefore from "./pictures/review/page-before.png?url"
import pageDifference from "./pictures/review/page-difference.png?url"
import { readPicture } from "./readPicture.ts"

export interface ExampleSteps {
  changed: PictureStep
  new: PictureStep
  removed: PictureStep
  large: PictureStep
  farApart: PictureStep
  issues: IssuesStep
  /** A story with long names, in many modes. */
  long: PictureStep
  longIssues: IssuesStep
  matching: MatchingStep
}

/** The fourth of twelve steps, after someone decided about three. */
export const exampleReview: Omit<ReviewView, "step"> = {
  title: "Refresh dialog and buttons",
  position: 3,
  decisions: ["approved", "approved", "rejected", ...Array.from({ length: 9 }, () => null)],
  showsDifference: false,
  firstLine: 0,
  problem: null,
  offer: "keys",
  reasons: IGNORE_REASONS
}

const FOLDER = ".refracto/cache/pictures/dialog--with-a-form/light-desktop"

const LONG_NAMES = {
  id: "components-forms-button--in-a-form-with-many-fields",
  modes: [
    "light-desktop",
    "dark-desktop",
    "light-tablet",
    "dark-tablet",
    "light-mobile",
    "dark-mobile",
    "high-contrast-desktop",
    "high-contrast-mobile"
  ]
}

/** Loads one step of each kind, with its pictures. */
export async function loadExampleSteps(): Promise<ExampleSteps> {
  const [before, after, difference, buttons, largeBefore, largeAfter, largeDifference] = await Promise.all([
    readPicture(dialogBefore),
    readPicture(dialogAfter),
    readPicture(dialogDifference),
    readPicture(form),
    readPicture(pageBefore),
    readPicture(pageAfter),
    readPicture(pageDifference)
  ])

  const issues: IssuesStep = {
    kind: "issues",
    id: "button--in-a-form",
    modes: ["light-desktop", "light-mobile"],
    picture: buttons,
    files: [`${FOLDER}/after.png`],
    issues: [
      {
        title: "Buttons must have discernible text",
        rule: "button-name",
        standard: "4.1.2 A",
        impact: "critical",
        html: '<button class="send">',
        elements: 1,
        boxes: [[127, 44, 32, 32]],
        onlyIn: null
      },
      {
        title: "Elements must meet minimum color contrast ratio thresholds",
        rule: "color-contrast",
        standard: "1.4.3 AA",
        impact: "serious",
        html: '<button class="save">Save draft</button>',
        elements: 3,
        boxes: [[337, 44, 94, 32]],
        onlyIn: null
      },
      {
        title: "All touch targets must be 24px large, or leave sufficient space",
        rule: "target-size",
        standard: "2.5.8 AA",
        impact: "moderate",
        html: '<input type="checkbox" role="switch">',
        elements: 1,
        boxes: [[193, 50, 39, 20]],
        onlyIn: null
      }
    ]
  }

  const changed: PictureStep = {
    kind: "picture",
    id: "dialog--with-a-form",
    state: "changed",
    mode: "light-desktop",
    modes: ["light-desktop", "dark-desktop", "light-mobile", "dark-mobile"],
    before,
    after,
    difference,
    areas: [[259, 155, 238, 37]],
    share: 0.036,
    sizeChanged: false,
    files: [`${FOLDER}/before.png`, `${FOLDER}/after.png`, `${FOLDER}/difference.png`],
    note: null
  }

  const large: PictureStep = {
    ...changed,
    id: "booking--flights",
    modes: ["light-desktop", "light-mobile"],
    before: largeBefore,
    after: largeAfter,
    difference: largeDifference,
    areas: [[616, 549, 95, 30]],
    share: 0.004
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
      ...changed,
      state: "new",
      before: null,
      difference: null,
      areas: [],
      share: null,
      files: [`${FOLDER}/after.png`],
      note: "Two captures of this story disagreed, so this picture may be the wrong one."
    },
    removed: {
      ...changed,
      state: "removed",
      after: null,
      difference: null,
      areas: [],
      share: null,
      files: [`${FOLDER}/before.png`],
      note: "This story is no longer in the Storybook. Approve to delete its picture."
    },
    issues,
    long: { ...changed, ...LONG_NAMES, mode: "light-tablet" },
    longIssues: {
      ...issues,
      ...LONG_NAMES,
      issues: issues.issues.map((issue) => ({
        ...issue,
        boxes: [],
        onlyIn: "high-contrast-desktop, high-contrast-mobile"
      }))
    },
    matching: {
      kind: "matching",
      stories: 14,
      note: "The approved pictures are from Chromium 150, and this run used Chromium 151."
    }
  }
}
