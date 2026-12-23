import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleTeam } from "../../../../testing/samples.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { MemberCard } from "./MemberCard.tsx"

const member = sampleTeam[0]!

const meta = {
  title: "Team/MemberCard",
  component: MemberCard,
  args: { member },
  decorators: [withSpace({ width: 400 })]
} satisfies Meta<typeof MemberCard>

export default meta

type Story = StoryObj<typeof meta>

export const OwnsComponents: Story = {}

export const OwnsNothing: Story = { args: { member: { ...member, components: [], minutesPerReview: null } } }

export const LongName: Story = {
  args: { member: { ...member, person: { ...member.person, name: "Alexandria Hernández-Watanabe de la Cruz" } } }
}
