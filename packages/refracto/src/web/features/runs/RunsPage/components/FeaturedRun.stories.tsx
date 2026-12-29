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

export const HalfReviewed: Story = {
  args: {
    run: { ...sampleRun("1042"), title: "feat(tokens): use the brighter brand blue in buttons, links, and ratings" }
  }
}

export const NotStarted: Story = { args: { run: sampleRun("1041") } }

export const LongTitleWithoutAuthor: Story = {
  args: {
    run: {
      ...sampleRun("1041"),
      author: null,
      title:
        "fix(components): keep focus inside dialogs, menus, and popovers when someone closes the one on top, and give it back to the button that opened them"
    }
  }
}
