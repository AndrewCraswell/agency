import type { Meta, StoryObj } from "@storybook/react-vite"
import { failsToAnswer, neverAnswers, withOneWeek } from "../../../testing/sources.ts"
import { AccessibilityPage } from "./AccessibilityPage.tsx"

const meta = {
  title: "Pages/Accessibility",
  component: AccessibilityPage,
  parameters: { url: "/accessibility" }
} satisfies Meta<typeof AccessibilityPage>

export default meta

type Story = StoryObj<typeof meta>

export const OpenIssues: Story = {}

export const FirstWeek: Story = { parameters: { source: withOneWeek } }

export const NoIssues: Story = {
  parameters: {
    source: () => ({
      loadAccessibility: async () => ({ problems: [], featuredIssueIds: [], openByWeek: [], stopped: null })
    })
  }
}

export const Loading: Story = { parameters: { source: () => ({ loadAccessibility: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ loadAccessibility: failsToAnswer }) } }
