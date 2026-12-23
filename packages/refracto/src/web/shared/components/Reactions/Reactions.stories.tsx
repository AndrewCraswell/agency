import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { samplePerson } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { Reactions } from "./Reactions.tsx"

const [me, kat, mona, daisy] = ["ada", "kat", "mona", "daisy"].map(samplePerson)

const meta = {
  title: "Shared/Reactions",
  component: Reactions,
  args: { onToggle: fn() },
  decorators: [withSpace({ width: 300 })]
} satisfies Meta<typeof Reactions>

export default meta

type Story = StoryObj<typeof meta>

export const FromOthers: Story = { args: { reactions: [{ emoji: "👍", people: [kat!, mona!] }] } }

export const WithYours: Story = {
  args: {
    reactions: [
      { emoji: "🎉", people: [me!, kat!] },
      { emoji: "👍", people: [mona!] }
    ]
  }
}

export const ManyKinds: Story = {
  args: {
    reactions: ["👍", "👀", "🎉", "✅", "❤️", "🙏", "🚀", "💯"].map((emoji, index) => ({
      emoji,
      people: [kat!, mona!, daisy!].slice(index % 3)
    }))
  }
}
