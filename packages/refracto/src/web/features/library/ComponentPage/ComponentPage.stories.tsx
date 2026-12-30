import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentDetails } from "../../../../review/model.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers, withLongNames } from "../../../testing/sources.ts"
import { ComponentPage } from "./ComponentPage.tsx"

const meta = {
  title: "Pages/Component",
  component: ComponentPage,
  parameters: { url: "/library/button-primary" }
} satisfies Meta<typeof ComponentPage>

export default meta

type Story = StoryObj<typeof meta>

function withComponent(edit: (component: ComponentDetails) => Partial<ComponentDetails>) {
  return (demo: ReviewSource): Partial<ReviewSource> => ({
    async loadComponent(id) {
      const component = await demo.loadComponent(id)

      return component && { ...component, ...edit(component) }
    }
  })
}

export const Stories: Story = {}

export const History: Story = { parameters: { url: "/library/button-primary?tab=history" } }

export const HistoryWithLongNames: Story = {
  parameters: { url: "/library/button-primary?tab=history", source: withLongNames }
}

export const Accessibility: Story = { parameters: { url: "/library/button-primary?tab=accessibility" } }

export const NoIssues: Story = { parameters: { url: "/library/switch-checked?tab=accessibility" } }

export const Loading: Story = { parameters: { source: () => ({ loadComponent: neverAnswers }) } }

export const Missing: Story = { parameters: { url: "/library/nothing" } }

export const FlakyStory: Story = {
  parameters: {
    source: withComponent(({ stories }) => ({
      stories: stories.map((story, index) => ({ ...story, isFlaky: index === 0 }))
    }))
  }
}

export const OneVersion: Story = {
  parameters: {
    url: "/library/button-primary?tab=history",
    source: withComponent(() => ({ versions: [] }))
  }
}

export const IssuesUnavailable: Story = {
  parameters: {
    url: "/library/button-primary?tab=accessibility",
    source: () => ({ loadAccessibility: failsToAnswer })
  }
}

export const Unavailable: Story = { parameters: { source: () => ({ loadComponent: failsToAnswer }) } }
