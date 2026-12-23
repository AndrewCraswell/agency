import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleRun } from "../../../../testing/samples.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { WaitingRun } from "./WaitingRun.tsx"

const meta = {
  title: "Runs/WaitingRun",
  component: WaitingRun,
  decorators: [withSpace({ width: "100%", maxWidth: 480 })]
} satisfies Meta<typeof WaitingRun>

export default meta

type Story = StoryObj<typeof meta>

export const Stories: Story = { args: { run: sampleRun("1041") } }

export const Screenshots: Story = { args: { run: sampleRun("1039") } }

export const LongTitle: Story = {
  args: { run: { ...sampleRun("1041"), title: "Move every overlay to the new focus rules and remove the old ones" } }
}
