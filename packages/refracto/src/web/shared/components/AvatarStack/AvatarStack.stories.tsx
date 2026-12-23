import type { Meta, StoryObj } from "@storybook/react-vite"
import { samplePerson } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { AvatarStack } from "./AvatarStack.tsx"

const [kat, mona, daisy, robert, lydia] = ["kat", "mona", "daisy", "robert", "lydia"].map(samplePerson)

const meta = {
  title: "Shared/AvatarStack",
  component: AvatarStack,
  args: { people: [kat!, mona!] },
  decorators: [withSpace({})]
} satisfies Meta<typeof AvatarStack>

export default meta

type Story = StoryObj<typeof meta>

export const FewPeople: Story = {}

export const Answers: Story = {
  args: {
    size: 28,
    people: [
      { ...kat!, mark: "rejected" },
      { ...mona!, mark: "approved" },
      { ...daisy!, mark: "approved" }
    ]
  }
}

export const ManyPeople: Story = { args: { people: [kat!, mona!, daisy!, robert!, lydia!] } }

export const MostlyUnknownPeople: Story = { args: { people: [kat!, mona!], count: 48 } }
