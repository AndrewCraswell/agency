import type { Meta, StoryObj } from "@storybook/react-vite"
import { setDetailsPanel } from "../../../testing/detailsPanel.ts"
import { failsToAnswer, neverAnswers, withAccessibility, withLongNames } from "../../../testing/sources.ts"
import { ProblemPage } from "./ProblemPage.tsx"

const meta = {
  title: "Pages/Problem",
  component: ProblemPage,
  parameters: { url: "/accessibility/contrast" }
} satisfies Meta<typeof ProblemPage>

export default meta

type Story = StoryObj<typeof meta>

export const SharedFix: Story = {}

export const LongNames: Story = { parameters: { source: withLongNames } }

export const ScreenReader: Story = { parameters: { url: "/accessibility/name" } }

export const SmallTarget: Story = { parameters: { url: "/accessibility/size" } }

/** Refracto finds problems before it can suggest how to fix them. */
export const NoFixKnown: Story = {
  parameters: {
    source: withAccessibility(({ problems }) => ({
      problems: problems.map((problem) => ({
        ...problem,
        colors: null,
        issues: problem.issues.map((issue) => ({ ...issue, fix: null }))
      }))
    }))
  }
}

export const AlreadyFixed: Story = { parameters: { url: "/accessibility/gone" } }

export const DetailsOpen: Story = {
  play: async ({ canvas, userEvent }) => {
    await setDetailsPanel(true)
    await userEvent.click(await canvas.findByRole("button", { name: "Details" }))
    await canvas.findByText("axe-core")
  }
}

export const Loading: Story = { parameters: { source: () => ({ loadAccessibility: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ loadAccessibility: failsToAnswer }) } }
