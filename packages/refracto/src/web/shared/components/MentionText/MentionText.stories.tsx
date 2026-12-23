import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { reviewRun } from "../../../testing/samples.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { MentionText } from "./MentionText.tsx"

const mona = { id: "mona", name: "Mona Kane", memberCount: null }
const me = { id: "ada", name: "Ada Kowalski", memberCount: null }

const meta = {
  title: "Shared/MentionText",
  component: MentionText,
  args: {
    run: reviewRun,
    mentions: [mona],
    text: "Good catch. @Mona Kane you own Dropdown, is it OK if I add them here?"
  },
  decorators: [withSpace({ width: 340, paddingTop: 260 })]
} satisfies Meta<typeof MentionText>

export default meta

type Story = StoryObj<typeof meta>

export const Someone: Story = {}

export const You: Story = { args: { mentions: [me], text: "Is blue right here, @Ada Kowalski?" } }

export const InsideTheCommentBox: Story = { args: { run: undefined } }

export const PersonCard: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "@Mona Kane" }))
    await screen.findByText("Owns")
  }
}

export const PersonCardLoading: Story = {
  parameters: { source: () => ({ loadPerson: neverAnswers }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "@Mona Kane" }))
    await screen.findByRole("group", { name: "Mona Kane" })
  }
}

export const PersonCardUnavailable: Story = {
  parameters: { source: () => ({ loadPerson: failsToAnswer }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "@Mona Kane" }))
    await screen.findByRole("group", { name: "Mona Kane" })
  }
}
