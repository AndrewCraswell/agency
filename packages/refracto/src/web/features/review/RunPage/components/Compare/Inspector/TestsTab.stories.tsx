import type { Meta, StoryObj } from "@storybook/react-vite"
import type { TestStep } from "../../../../../../../review/model.ts"
import { sampleShot } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { TestsTab } from "./TestsTab.tsx"

const failed = sampleShot("dialog--default").test

const meta = {
  title: "Review/TestsTab",
  component: TestsTab,
  args: { test: failed, failure: null },
  decorators: [withSpace({ width: 326, padding: 0 })]
} satisfies Meta<typeof TestsTab>

export default meta

type Story = StoryObj<typeof meta>

const timeout = {
  label: "Took too long",
  title: "The story took too long",
  details: "It wasn’t ready after 30 seconds."
}

const nested: readonly TestStep[] = [
  { label: "Open the dialog", status: "failed", durationMs: 412, depth: 0 },
  { label: "Click “Edit profile”", status: "passed", durationMs: 38, depth: 1 },
  {
    label: "Look for the button that saves the profile and closes the dialog",
    status: "failed",
    durationMs: 374,
    depth: 1
  },
  { label: "Find “Save”", status: "failed", durationMs: 374, depth: 2 },
  { label: "Close it", status: "skipped", durationMs: null, depth: 1 },
  { label: "Reset the form", status: "skipped", durationMs: null, depth: 0 }
]

export const Failed: Story = { args: { isBlocking: true } }

export const StepsInsideSteps: Story = {
  args: {
    test: failed && {
      ...failed,
      details: failed.details && { ...failed.details, steps: nested, leftOutCount: 140, durationMs: 14_200 }
    }
  }
}

export const Passed: Story = { args: { test: sampleShot("dropdown--open").test } }

export const AlreadyFailing: Story = { args: { isOldFailure: true } }

export const RanOutOfTime: Story = {
  args: {
    test: {
      hasFailed: true,
      message: null,
      details: {
        durationMs: 30_000,
        renderMs: 21,
        steps: [{ label: "Wait for the server", status: "failed", durationMs: null, depth: 0 }],
        leftOutCount: 0,
        failure: null
      }
    },
    failure: timeout
  }
}

export const StoryFailed: Story = {
  args: {
    test: null,
    failure: {
      label: "Didn’t render",
      title: "The story didn’t render",
      details: "TypeError: Cannot read properties of undefined (reading 'tabs')"
    }
  }
}

export const PassedWithoutSteps: Story = { args: { test: { hasFailed: false, message: null, details: null } } }

export const NoTest: Story = { args: { test: null } }

export const FailedWithoutPicture: Story = { args: { hasPicture: false, isBlocking: true } }

export const RemovedStory: Story = { args: { test: null, isRemoved: true } }
