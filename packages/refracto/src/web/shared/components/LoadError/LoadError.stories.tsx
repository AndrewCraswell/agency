import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { withSpace } from "../../../testing/withSpace.tsx"
import { LoadError } from "./LoadError.tsx"

const meta = {
  title: "Shared/LoadError",
  component: LoadError,
  args: { subject: "Your runs", error: new Error(), isRetrying: false, onRetry: fn() },
  decorators: [withSpace({ display: "flex", height: 420 })]
} satisfies Meta<typeof LoadError>

export default meta

type Story = StoryObj<typeof meta>

export const Page: Story = {}

export const Retrying: Story = { args: { isRetrying: true } }

export const PartOfAPage: Story = { args: { subject: "Comments", isSmall: true } }

export const WithAReason: Story = {
  args: {
    subject: "Comments",
    isSmall: true,
    error: { status: 403, data: { message: "You can’t open this project." } }
  }
}
