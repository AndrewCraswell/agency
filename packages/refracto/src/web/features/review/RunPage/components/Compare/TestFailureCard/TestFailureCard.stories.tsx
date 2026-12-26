import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleShot } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { TestFailureCard } from "./TestFailureCard.tsx"

const { message, details } = sampleShot("dialog--default").test!

const meta = {
  title: "Review/TestFailureCard",
  component: TestFailureCard,
  args: { message: message!, details: details! },
  decorators: [withSpace({ width: 700 })]
} satisfies Meta<typeof TestFailureCard>

export default meta

type Story = StoryObj<typeof meta>

const missingButton = `Unable to find an accessible element with the role "button" and name "Save"

Here are the accessible roles:

    dialog:
      Name "Edit profile"`

export const Check: Story = {}

export const Narrow: Story = { decorators: [withSpace({ width: 340 })] }

/** An error that isn't about two values. */
export const Error: Story = {
  args: {
    message: { title: "The interaction test failed", details: missingButton },
    details: {
      ...details!,
      failure: { ...details!.failure!, error: "TestingLibraryElementError", expected: null, received: null }
    }
  }
}

/** All that an older run knows. */
export const WithoutSteps: Story = { args: { message: { ...message!, details: missingButton }, details: null } }
