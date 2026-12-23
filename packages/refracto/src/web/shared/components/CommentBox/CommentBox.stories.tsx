import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn, screen } from "storybook/test"
import { MOST_PICTURES } from "../../../../review/source.ts"
import { reviewRun, sampleShot } from "../../../testing/samples.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { CommentBox, type CommentBoxProps } from "./CommentBox.tsx"
import { EMPTY_COMMENT } from "./commentDraft.ts"

/** Whoever uses the box keeps what is in it. */
function WritingBox({ draft: start, ...props }: Omit<CommentBoxProps, "onChange">) {
  const [draft, setDraft] = useState(start)

  return <CommentBox {...props} draft={draft} onChange={setDraft} />
}

const picture = sampleShot("button--primary").after!
const words = { ...EMPTY_COMMENT, text: "Is the text bigger on purpose?" }

const meta = {
  title: "Shared/CommentBox",
  component: WritingBox,
  args: {
    run: reviewRun,
    label: "Comment",
    placeholder: "Say what you see",
    draft: EMPTY_COMMENT,
    onSend: fn(async () => true)
  },
  decorators: [withSpace({ width: 368, minHeight: 420 })]
} satisfies Meta<typeof WritingBox>

export default meta

type Story = StoryObj<typeof meta>

export const Empty: Story = {}

export const Calm: Story = { args: { isCalm: true, placeholder: "Reply" } }

export const Written: Story = { args: { draft: words, canBlock: true } }

export const Blocking: Story = { args: { draft: { ...words, isBlocking: true }, canBlock: true } }

export const LongText: Story = {
  args: {
    draft: { ...EMPTY_COMMENT, text: "Both rows need the same height, or the list jumps when it loads. ".repeat(5) }
  }
}

export const WithPictures: Story = { args: { draft: { ...words, pictures: [picture, picture] } } }

export const FullOfPictures: Story = {
  args: { draft: { ...words, pictures: Array.from({ length: MOST_PICTURES }, () => picture) } }
}

export const Sending: Story = { args: { draft: words, status: "sending" } }

export const NotSent: Story = { args: { draft: words, status: "failed" } }

export const Editing: Story = { args: { draft: words, kind: "edit" } }

export const NoteMissing: Story = { args: { kind: "note", rows: 3, isInvalid: true } }

export const Mentioning: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("textbox", { name: "Comment" }), "Is this right, @da")
    await screen.findByRole("option", { name: /Daisy Phillips/ })
  }
}

export const NobodyFound: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("textbox", { name: "Comment" }), "@Zoe")
    await screen.findByRole("group", { name: "Mention someone" })
  }
}

export const LookingForPeople: Story = {
  parameters: { source: () => ({ findPeople: neverAnswers }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("textbox", { name: "Comment" }), "@da")
    await screen.findByRole("group", { name: "Mention someone" })
  }
}

export const PeopleUnavailable: Story = {
  parameters: { source: () => ({ findPeople: failsToAnswer }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("textbox", { name: "Comment" }), "@da")
    await screen.findByRole("group", { name: "Mention someone" })
  }
}

export const NoAccessYet: Story = {
  play: async ({ canvas, userEvent }) => {
    const box = await canvas.findByRole("textbox", { name: "Comment" })
    await userEvent.type(box, "@Isaac")
    await userEvent.click(await screen.findByRole("option", { name: /Isaac/ }))
    await canvas.findByRole("button", { name: "Invite" })
  }
}
