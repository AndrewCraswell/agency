import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleChange } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { TestsTab } from "./TestsTab.tsx"

const meta = {
  title: "Review/TestsTab",
  component: TestsTab,
  args: { failure: null },
  decorators: [withSpace({ width: 336 })]
} satisfies Meta<typeof TestsTab>

export default meta

type Story = StoryObj<typeof meta>

const longError = `Unable to find an accessible element with the role "button" and name "Save"

Here are the accessible roles:

    dialog:
      Name "Edit profile"

    at Object.play (http://localhost:6006/src/components/Dialog/Dialog.stories.tsx:42:26)`

export const Failed: Story = { args: { test: sampleChange("dialog--default").test } }

export const FailedWithoutSteps: Story = {
  args: {
    test: { hasFailed: true, steps: [], message: { title: "The interaction test failed", details: longError } }
  }
}

export const AlreadyFailing: Story = {
  args: { test: sampleChange("dialog--default").test, isOldFailure: true }
}

export const StoryFailed: Story = {
  args: {
    test: null,
    failure: { label: "Took too long", title: "The story took too long", details: "It wasn’t ready after 30 seconds." }
  }
}

export const PassedWithoutSteps: Story = { args: { test: { hasFailed: false, steps: [], message: null } } }

export const NoTest: Story = { args: { test: null } }
