import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import type { Shot } from "../../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../../review/verdicts.ts"
import { reviewRun, sampleChange, sampleShot } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { AccessibilityTab } from "./AccessibilityTab.tsx"

const change = sampleChange("button--form")
const shot = sampleShot("button--form")
const newIssues = change.issues.filter(({ states }) => states[shot.id] === "new")

/** A screenshot without issues. */
function withoutIssues(edit: Partial<Shot> = {}): Screenshot {
  return { change: { ...change, issues: [] }, shot: { ...shot, ...edit } }
}

const meta = {
  title: "Review/AccessibilityTab",
  component: AccessibilityTab,
  args: {
    current: { change, shot },
    rules: reviewRun.rules,
    newIssues,
    activeIssueId: newIssues[0]?.id ?? null,
    reasonOf: (): string | null => null,
    onActiveIssue: fn(),
    onIgnore: fn()
  },
  decorators: [withSpace({ width: 326, padding: 0 })]
} satisfies Meta<typeof AccessibilityTab>

export default meta

type Story = StoryObj<typeof meta>

export const NewIssues: Story = {}

export const EverySectionOpen: Story = {
  args: { newIssues: [], reasonOf: () => "Fix is planned" },
  play: async ({ canvas, userEvent }) => {
    for (const name of [/^Ignored/, /^Already on main/, /^Passed/]) {
      await userEvent.click(await canvas.findByRole("button", { name }))
    }
  }
}

export const AllPassed: Story = { args: { current: withoutIssues(), newIssues: [] } }

/** An older run doesn't say which rules passed. */
export const NothingFound: Story = { args: { current: withoutIssues({ passedRules: null }), newIssues: [] } }

export const ChecksOff: Story = { args: { current: withoutIssues({ checkOffBy: "project" }), newIssues: [] } }

export const ChecksOffForOneStory: Story = {
  args: { current: withoutIssues({ checkOffBy: "story" }), newIssues: [] }
}

export const TestFailedFirst: Story = {
  args: { current: withoutIssues({ hasFailed: true, test: sampleShot("dialog--default").test }), newIssues: [] }
}
