import type { Meta, StoryObj } from "@storybook/react-vite"
import { neverAnswers } from "../../../testing/sources.ts"
import { ComponentPage } from "./ComponentPage.tsx"

const meta = {
  title: "Pages/Component",
  component: ComponentPage,
  parameters: { url: "/library/button-primary" }
} satisfies Meta<typeof ComponentPage>

export default meta

type Story = StoryObj<typeof meta>

export const Stories: Story = {}

export const History: Story = { parameters: { url: "/library/button-primary?tab=history" } }

export const Accessibility: Story = { parameters: { url: "/library/button-primary?tab=accessibility" } }

export const NoIssues: Story = { parameters: { url: "/library/switch-checked?tab=accessibility" } }

export const Loading: Story = { parameters: { source: () => ({ loadComponent: neverAnswers }) } }

export const Missing: Story = { parameters: { url: "/library/nothing" } }
