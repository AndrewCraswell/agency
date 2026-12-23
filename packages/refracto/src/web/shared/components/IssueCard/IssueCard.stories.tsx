import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleProblem } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { IssueCard } from "./IssueCard.tsx"

const meta = {
  title: "Shared/IssueCard",
  component: IssueCard,
  decorators: [withSpace({ width: 400 })]
} satisfies Meta<typeof IssueCard>

export default meta

type Story = StoryObj<typeof meta>

export const Contrast: Story = { args: { ...sampleProblem("contrast"), scope: "Rating, Table and 3 more" } }

export const SmallTarget: Story = { args: { ...sampleProblem("size"), scope: "Pagination" } }

export const ScreenReader: Story = { args: { ...sampleProblem("name"), scope: "Slider" } }

export const Order: Story = { args: { ...sampleProblem("order"), scope: "Form" } }
