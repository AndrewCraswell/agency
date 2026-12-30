import type { Meta, StoryObj } from "@storybook/react-vite"
import { failsToAnswer, neverAnswers, withAccessibility, withLongNames, withOneWeek } from "../../../testing/sources.ts"
import { AccessibilityPage } from "./AccessibilityPage.tsx"

const meta = {
  title: "Pages/Accessibility",
  component: AccessibilityPage,
  parameters: { url: "/accessibility" }
} satisfies Meta<typeof AccessibilityPage>

export default meta

type Story = StoryObj<typeof meta>

export const OpenIssues: Story = {}

export const LongNames: Story = { parameters: { source: withLongNames } }

export const FirstWeek: Story = { parameters: { source: withOneWeek } }

export const NothingStopped: Story = { parameters: { source: withAccessibility(() => ({ stopped: null })) } }

export const FirstIssues: Story = {
  parameters: {
    source: withAccessibility(({ openByWeek }) => ({
      openByWeek: openByWeek.map((week, index) => (index === 0 ? { ...week, count: 0 } : week))
    }))
  }
}

export const SameAsBefore: Story = {
  parameters: {
    source: withAccessibility(({ openByWeek }) => ({
      openByWeek: openByWeek.map((week) => ({ ...week, count: openByWeek.at(-1)!.count }))
    }))
  }
}

export const NoneOfMine: Story = {
  parameters: {
    source: withAccessibility(({ problems }) => ({
      problems: problems.map((problem) => ({
        ...problem,
        issues: problem.issues.map((issue) => ({ ...issue, component: { ...issue.component, owner: null } }))
      }))
    }))
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("switch", { name: "Only mine" }))
    await canvas.findByText("None of your components have issues")
  }
}

export const NoIssues: Story = {
  parameters: {
    source: () => ({
      loadAccessibility: async () => ({ problems: [], featuredIssueIds: [], openByWeek: [], stopped: null })
    })
  }
}

export const Loading: Story = { parameters: { source: () => ({ loadAccessibility: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ loadAccessibility: failsToAnswer }) } }
