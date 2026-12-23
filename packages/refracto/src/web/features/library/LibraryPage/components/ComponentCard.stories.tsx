import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleComponents } from "../../../../testing/samples.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { ComponentCard } from "./ComponentCard.tsx"

const component = sampleComponents[0]!

const meta = {
  title: "Library/ComponentCard",
  component: ComponentCard,
  args: { component },
  decorators: [withSpace({ width: 340 })]
} satisfies Meta<typeof ComponentCard>

export default meta

type Story = StoryObj<typeof meta>

export const HasIssues: Story = {}

export const NoIssues: Story = { args: { component: { ...component, issueCount: 0 } } }

export const LongName: Story = {
  args: { component: { ...component, name: "NavigationDrawerCollapsibleSectionWithBadge" } }
}

export const NoPicture: Story = { args: { component: { ...component, picture: null } } }
