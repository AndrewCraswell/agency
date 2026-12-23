import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ReviewSource } from "../../../../review/source.ts"
import { ProblemPage } from "./ProblemPage.tsx"

const meta = {
  title: "Pages/Problem",
  component: ProblemPage,
  parameters: { url: "/accessibility/contrast" }
} satisfies Meta<typeof ProblemPage>

export default meta

type Story = StoryObj<typeof meta>

export const SharedFix: Story = {}

export const ScreenReader: Story = { parameters: { url: "/accessibility/name" } }

export const SmallTarget: Story = { parameters: { url: "/accessibility/size" } }

/** Refracto finds problems before it can suggest how to fix them. */
export const NoFixKnown: Story = {
  parameters: {
    source: (demo: ReviewSource) => ({
      loadAccessibility: async () => {
        const overview = await demo.loadAccessibility()

        return {
          ...overview,
          problems: overview.problems.map((problem) => ({
            ...problem,
            colors: null,
            issues: problem.issues.map((issue) => ({ ...issue, fix: null }))
          }))
        }
      }
    })
  }
}

export const AlreadyFixed: Story = { parameters: { url: "/accessibility/gone" } }
