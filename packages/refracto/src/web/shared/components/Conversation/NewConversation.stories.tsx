import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { reviewRun, sampleChange, sampleShot } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { NewConversation } from "./NewConversation.tsx"

const change = sampleChange("checkbox--checked")

const place = {
  changeId: change.id,
  shotId: sampleShot(change.id).id,
  x: 0.4,
  y: 0.3,
  area: null,
  part: "Email me a copy"
}

const meta = {
  title: "Shared/NewConversation",
  component: NewConversation,
  args: { run: reviewRun, change, place, onClose: fn() },
  decorators: [withSpace({ width: 400 })]
} satisfies Meta<typeof NewConversation>

export default meta

type Story = StoryObj<typeof meta>

export const AboutAPart: Story = {}

export const AboutAnArea: Story = { args: { place: { ...place, part: null, area: [0.1, 0.1, 0.5, 0.5] } } }

export const AboutASpot: Story = { args: { place: { ...place, part: null } } }
