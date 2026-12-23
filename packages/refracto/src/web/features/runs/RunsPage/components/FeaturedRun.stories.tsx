import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleRun } from "../../../../testing/samples.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { FeaturedRun } from "./FeaturedRun.tsx"

const meta = {
  title: "Runs/FeaturedRun",
  component: FeaturedRun,
  decorators: [withSpace({ width: "100%", maxWidth: 860 })]
} satisfies Meta<typeof FeaturedRun>

export default meta

type Story = StoryObj<typeof meta>

export const HalfReviewed: Story = { args: { run: sampleRun("1042") } }

export const NotStarted: Story = { args: { run: sampleRun("1041") } }

export const LongTitleWithoutAuthor: Story = {
  args: {
    run: {
      ...sampleRun("1041"),
      author: null,
      title: "Move every overlay to the new focus rules and remove the old ones"
    }
  }
}
