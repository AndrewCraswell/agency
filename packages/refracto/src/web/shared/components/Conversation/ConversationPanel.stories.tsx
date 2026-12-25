import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, screen } from "storybook/test"
import type { Conversation, Message } from "../../../../review/model.ts"
import { reviewRun, sampleChange, sampleConversation, samplePerson, sampleShot } from "../../../testing/samples.ts"
import { withNothingSaved } from "../../../testing/sources.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { ConversationPanel } from "./ConversationPanel.tsx"

const answered = sampleConversation("t2")
const picture = sampleShot("button--primary").after!

function changeMessage(conversation: Conversation, index: number, change: Partial<Message>): Conversation {
  return {
    ...conversation,
    messages: conversation.messages.map((message, at) => (at === index ? { ...message, ...change } : message))
  }
}

const meta = {
  title: "Shared/ConversationPanel",
  component: ConversationPanel,
  args: {
    run: reviewRun,
    conversation: answered,
    change: sampleChange("button--primary"),
    onBack: fn(),
    onMove: fn()
  },
  decorators: [withSpace({ width: 400, minHeight: 480 })]
} satisfies Meta<typeof ConversationPanel>

export default meta

type Story = StoryObj<typeof meta>

export const Answered: Story = {}

export const WithSomethingNew: Story = {
  args: { conversation: sampleConversation("t1"), change: sampleChange("dialog--default") }
}

export const Blocking: Story = {
  args: { conversation: sampleConversation("t3"), change: sampleChange("dropdown--open") }
}

export const Resolved: Story = {
  args: { conversation: sampleConversation("t6"), change: sampleChange("tabs--vertical") }
}

export const PartMissing: Story = {
  args: { conversation: { ...answered, isPartMissing: true, oldPicture: picture } }
}

export const WithPicture: Story = { args: { conversation: changeMessage(answered, 2, { pictures: [picture] }) } }

export const EditedAndDeleted: Story = {
  args: {
    conversation: changeMessage(changeMessage(answered, 0, { isDeleted: true, text: "" }), 1, { isEdited: true })
  }
}

export const SentByEmail: Story = {
  args: {
    conversation: changeMessage(answered, 1, {
      text: "@Mona Kane, do the small and large buttons change too?",
      mentions: [{ id: "mona", name: samplePerson("mona").name, memberCount: null }],
      isEmailed: true
    })
  }
}

export const EditingYours: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for your comment" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }))
    await canvas.findByRole("button", { name: "Save" })
  }
}

export const AddingAReaction: Story = {
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole("button", { name: "Add a reaction" })
    await userEvent.click(first!)
    await screen.findByRole("button", { name: "All emoji" })
  }
}

export const ReactionNotSaved: Story = {
  parameters: { source: withNothingSaved },
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole("button", { name: "Add a reaction" })
    await userEvent.click(first!)
    await userEvent.click(await screen.findByRole("button", { name: /Thumbs up/ }))
    await canvas.findByText("Your reaction wasn’t saved")
  }
}

export const ReplyNotSent: Story = {
  parameters: { source: withNothingSaved },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("textbox", { name: "Reply" }), "Thanks, that helps")
    await userEvent.click(canvas.getByRole("button", { name: "Send (Enter)" }))
    await canvas.findByText("Not sent. Your words are still here.")
    // The pointer stays on the button, so its tooltip opens a moment later.
    await screen.findByRole("tooltip", { name: "Send (Enter)" })
  }
}
