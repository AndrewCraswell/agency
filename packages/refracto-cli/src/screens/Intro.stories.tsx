import type { Meta, StoryObj } from "@storybook/react-vite"
import { drawIntro } from "./drawIntro.ts"
import { Terminal } from "./Terminal.tsx"

const meta = {
  title: "Screens/Intro",
  component: Terminal,
  args: { text: drawIntro("1.0.0"), rows: 10 }
} satisfies Meta<typeof Terminal>

export default meta

export const Default: StoryObj<typeof meta> = {}
