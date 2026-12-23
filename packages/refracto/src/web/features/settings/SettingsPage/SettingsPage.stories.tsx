import type { Meta, StoryObj } from "@storybook/react-vite"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { SettingsPage } from "./SettingsPage.tsx"

const meta = {
  title: "Pages/Settings",
  component: SettingsPage,
  parameters: { url: "/settings" }
} satisfies Meta<typeof SettingsPage>

export default meta

type Story = StoryObj<typeof meta>

export const You: Story = {}

export const Project: Story = { parameters: { url: "/settings?tab=project" } }

export const LoadingProject: Story = {
  parameters: { url: "/settings?tab=project", source: () => ({ loadProject: neverAnswers }) }
}

export const ProjectUnavailable: Story = {
  parameters: { url: "/settings?tab=project", source: () => ({ loadProject: failsToAnswer }) }
}
