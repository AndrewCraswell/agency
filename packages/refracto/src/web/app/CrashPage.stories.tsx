import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { CrashPage } from "./CrashPage.tsx"

const meta = {
  title: "App/CrashPage",
  component: CrashPage,
  args: { error: new Error("The page stopped working."), resetErrorBoundary: fn() }
} satisfies Meta<typeof CrashPage>

export default meta

type Story = StoryObj<typeof meta>

export const Crashed: Story = {}
